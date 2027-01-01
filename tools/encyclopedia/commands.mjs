/**
 * The Encyclopedia's chat commands guide (Austin 2026-12-09: "We should document the commands
 * somewhere"), at /encyclopedia/how/chat-commands/. It is drawn from the game's own list, so it
 * cannot drift from it:
 *
 * - which commands, in which order, and each one's line: js/slash-commands.js commandHelp() (the
 *   COMMAND_HELP lines /help and the hold-? sheet show). A command added to that list shows here
 *   at the next build (/treehouse, lane fix1210a, slots in that way); one taken out goes.
 * - when each one says no: js/slash-commands.js slashPlan, run here in each case of COMMAND_CASES.
 *   Every refusal on the page is the game's own answer in that case, word for word.
 * - a few lines of our own per command (COMMAND_MORE), each checked by a fact like any guide's.
 *
 * Left off, as the in-game list leaves them off: the jokes and easter eggs (COMMAND_HELP_LEFT_OUT),
 * the staff commands Glitch had (STAFF_COMMANDS), the team's own (TEAM_COMMANDS: /code) and the administrators' /tp (js/admin-teleport.js),
 * which answers "Unknown command" to everyone else.
 *
 *   node tools/encyclopedia/commands.mjs --check   exit 1 when the built page lists other commands
 *                                                  than the game's list (tests/chat-commands-guide.test.js)
 *
 * The page itself is written by tools/encyclopedia/build.mjs with the other guides (guides.mjs).
 */
import { existsSync, readFileSync } from 'node:fs';
import { esc } from './parts.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COMMAND_HELP_LEFT_OUT,
  STAFF_COMMANDS,
  TEAM_COMMANDS,
  STUCK_COOLDOWN_MS,
  STUCK_MENU,
  commandHelp,
  isCommandHelp,
  slashPlan,
} from '../../public/js/slash-commands.js?v=9bec2ec9';
import { GROUND_POSE, REST_ENERGY, SIT_LIE_TEXT, groundLie, seatCommand } from '../../public/js/sit-lie.js?v=f8035975';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(root, 'public');
/** A file of the game's (under public/) says these words, exactly. */
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };

export const COMMANDS_SLUG = 'chat-commands';
/** Where the page is, from the site root (the in-game list links it: js/slash-commands.js COMMAND_HELP_GUIDE). */
export const COMMANDS_PAGE = `encyclopedia/how/${COMMANDS_SLUG}/index.html`;
/** Commands that never go on the public page, whatever the list says: the administrators' own. */
export const ADMIN_ONLY = Object.freeze(['/tp', ...Object.keys(TEAM_COMMANDS), ...Object.keys(STAFF_COMMANDS).filter((c) => c.startsWith('/'))]);

const STUCK_MINUTES = STUCK_COOLDOWN_MS / 60000;

/** Out in the world: you hold every home place, a tower and a Butler, and stand on a street of Ur. */
const OUT = Object.freeze({ owned: true, inHome: false, room: 'street', place: '' });
/** Where every listed command works: at home on your home street, with everything held. */
const BASE = Object.freeze({
  who: [],
  home: Object.freeze({ owned: true, inHome: true, room: 'street', place: 'street' }),
  towerBuilt: true,
  apartment: Object.freeze({ id: 'apartment' }),
  treehouse: Object.freeze({ id: 'treehouse' }),
  butlerOwned: true,
  stuckWaitMs: 0,
});

/**
 * The cases a command can say no in: `when` in plain words, `ctx` what is so. Each is held against
 * `from` (where you would be otherwise: at home, or out in Ur), and shows under a command only when
 * slashPlan answers it with words (or with nothing) where `from` would have done something else.
 */
const AWAY = Object.freeze({ home: OUT });
export const COMMAND_CASES = Object.freeze([
  { when: 'You have no tower yet', ctx: { towerBuilt: false } },
  { when: 'You have no apartment', ctx: { apartment: null } },
  { when: 'You have no treehouse', ctx: { treehouse: null } },
  { when: 'You are not at home', ctx: AWAY },
  { when: 'You are on a quest in a quest room', from: AWAY, ctx: { instance: true, quest: true, questRoom: { title: 'A quest', solved: false } } },
  { when: 'You are somewhere with its own way out, like a race or a Party Space', from: AWAY, ctx: { instance: true } },
  { when: "You are visiting someone else's home", from: AWAY, ctx: { instance: true, homeVisit: true } },
  { when: 'You are dead', from: AWAY, ctx: { dead: true } },
  { when: 'You are in the middle of something', from: AWAY, ctx: { busy: true } },
  { when: `You used it less than ${STUCK_MINUTES} minutes ago`, from: AWAY, ctx: { stuckWaitMs: STUCK_COOLDOWN_MS - 60000 } },
  { when: 'You have no Butler', ctx: { butlerOwned: false } },
]);

const plan = (cmd, ctx) => slashPlan(cmd, { ...BASE, ...ctx });
/** Standing still on a floor, for the seat commands (js/sit-lie.js groundSitBlock). */
const STILL = Object.freeze({ onGround: true, climbing: false, water: false, moving: false, acting: false });
const outcome = (p) => (p ? JSON.stringify(p) : 'null');

/** When `cmd` says no: [{ when, say }] ('' say: it does nothing), from slashPlan itself. */
export function commandRefusals(cmd) {
  const out = [];
  for (const c of COMMAND_CASES) {
    const p = plan(cmd, { ...c.from, ...c.ctx });
    if (!p || outcome(p) === outcome(plan(cmd, { ...c.from }))) continue;
    if (typeof p.say === 'string') out.push({ when: c.when, say: p.say });
    else if (p.silent) out.push({ when: c.when, say: '' });
  }
  return out;
}

/** A refusal as the page's words. */
export const refusalLine = ({ when, say }) => (say ? `${when}: "${say}"` : `${when}: nothing happens.`);

/**
 * Our own lines under a command (plain words, links as in guides.mjs), each with the facts that
 * check it. A command the list does not show yet keeps its lines here for when it does (/treehouse).
 */
export const COMMAND_MORE = Object.freeze({
  '/home': {
    p: ["Without a house yet, it opens the Home window, where the [[item:magic_rock|Magic Rock]] gives you a [[item:homestreet_ticket]] to choose your street. At home, /home and /house take you between your home street and the inside of your house."],
    facts: [
      { say: 'Without a house yet, it opens the Home window', ok: () => plan('/home', { home: { owned: false } })?.travel?.[0] === 'teleport' && says('js/slash-commands.js', 'where the Magic Rock') },
      { say: 'take you between your home street and the inside of your house', ok: () => plan('/home', { home: { ...BASE.home, room: 'interior' } })?.travel?.[0] === 'outside' && plan('/house', {})?.travel?.[0] === 'inside' },
    ],
  },
  '/house': {
    p: ['From your Tower, it takes you back down into your house.'],
    facts: [{ say: 'From your Tower, it takes you back down into your house', ok: () => plan('/house', { onTowerFloor: true, home: { ...BASE.home, room: 'tower' } })?.travel?.[0] === 'house-from-tower' }],
  },
  '/apartment': {
    p: ['From your apartment, /home and /house take you home.'],
    facts: [{ say: 'From your apartment, /home and /house take you home', ok: () => plan('/home', { home: { ...BASE.home, place: 'apartment' } })?.travel?.[0] === 'teleport' && plan('/house', { home: { ...BASE.home, place: 'apartment' } })?.travel?.[0] === 'teleport-inside' }],
  },
  '/treehouse': {
    p: ['[[how:get-a-treehouse|How to get a treehouse]].'],
    facts: [],
  },
  '/leave': {
    p: ['It only works at home: anywhere else, use the signposts, or /stuck if you are stuck.'],
    facts: [{ say: 'It only works at home', ok: () => plan('/leave', { home: OUT })?.say && plan('/leave', {})?.travel?.[0] === 'return' }],
  },
  '/stuck': {
    p: [
      `The ${STUCK_MENU.label} row in the Menu does the same, with the same wait.`,
      'In a quest room it takes you out, back where you came in, at any time. A quest you have not finished ends when you leave its room.',
    ],
    facts: [
      { say: `once every ${STUCK_MINUTES} minutes`, ok: () => STUCK_COOLDOWN_MS === 5 * 60 * 1000 && commandHelp().some(([c, w]) => c === '/stuck' && w.includes(`once every ${STUCK_MINUTES} minutes`)) },
      { say: `The ${STUCK_MENU.label} row in the Menu does the same, with the same wait`, ok: () => says('js/features/slash-commands-feature.js', "runSlashCommand(engine, '/stuck');") },
      { say: 'at any time', ok: () => plan('/stuck', { home: OUT, instance: true, questRoom: { title: 'A quest', solved: false }, stuckWaitMs: 60000 })?.stuck === 'quest-room' },
      { say: 'A quest you have not finished ends when you leave its room', ok: () => says('js/slash-commands.js', 'An unfinished quest ends when you leave its room.') },
    ],
  },
  '/who': {
    p: ['Online it names the players on your street.'],
    facts: [{ say: 'Online it names the players on your street', ok: () => plan('/who', { who: ['Ada', 'Bo'] })?.say === 'Ada and Bo are here' }],
  },
  '/butler': {
    p: ['Your [[people:bag_butler|Butler]] answers in chat. Online, /butler and a message after it sends your Butler that message.'],
    facts: [{ say: '/butler and a message after it sends your Butler that message', ok: () => says('js/features/butler-im-feature.js', 'butlerImCommand(rest, engine)') }],
  },
  '/sit': {
    p: [
      'At home that is a chair, a stool, a bench, a sofa or an armchair. With none in reach, you sit down on the ground right where you are: on a street, at home or in a hall. Jump or walk to get up. /sit again while you sit turns you to face the other way.',
      `Not on a ladder, in the air, in water or while you are moving: "${SIT_LIE_TEXT.ladder}", "${SIT_LIE_TEXT.inAir}", "${SIT_LIE_TEXT.water}", "${SIT_LIE_TEXT.moving}"`,
    ],
    facts: [
      { say: 'you sit down on the ground right where you are', ok: () => seatCommand('sit', { body: STILL, seats: [] })?.ground === true && says('js/sit-lie.js', `GROUND_POSE = '${GROUND_POSE}'`) },
      { say: 'Jump or walk to get up', ok: () => SIT_LIE_TEXT.standTip === 'Jump or walk off to get up.' },
      { say: '/sit again while you sit turns you to face the other way', ok: () => seatCommand('sit', { body: STILL, seats: [], seated: { id: 'ground', pose: GROUND_POSE } })?.turn === true },
      { say: 'Not on a ladder, in the air, in water or while you are moving', ok: () => [['climbing', 'ladder'], ['water', 'water'], ['moving', 'moving']].every(([k, t]) => seatCommand('sit', { body: { ...STILL, [k]: true }, seats: [] })?.say === SIT_LIE_TEXT[t]) && seatCommand('sit', { body: { ...STILL, onGround: false }, seats: [] })?.say === SIT_LIE_TEXT.inAir },
    ],
  },
  '/lie': {
    p: [
      `On a sofa, a loveseat or a bed in your home or a home you are visiting. If someone is already on it: "${SIT_LIE_TEXT.taken}"`,
      `With none in reach, you lie down on the ground right where you are, if there is a level place as long as you are. On a ledge or a slope: "${SIT_LIE_TEXT.noGroundRoom}" Not on tables or other furniture. Jump or walk to get up. /lie again turns you round. Lying on the ground does not give you energy.`,
    ],
    facts: [
      { say: 'you lie down on the ground right where you are', ok: () => seatCommand('lie', { body: STILL, seats: [] })?.groundLie === true },
      { say: SIT_LIE_TEXT.noGroundRoom, ok: () => groundLie({ x: 20, y: 100, platforms: [{ x1: 0, y1: 100, x2: 40, y2: 100, pc_perm: -1 }] }).say === SIT_LIE_TEXT.noGroundRoom },
      { say: 'Not on tables or other furniture', ok: () => groundLie({ x: 200, y: 100, platforms: [{ x1: 0, y1: 100, x2: 400, y2: 100, pc_perm: -1, furnitureId: 1 }] }).say === SIT_LIE_TEXT.onPiece },
      { say: 'Lying on the ground does not give you energy', ok: () => says('js/features/energy-decay-feature.js', '!lyingOnGround(engine.playerSeat?.())') },
      { say: SIT_LIE_TEXT.taken, ok: () => seatCommand('lie', { body: STILL, seats: [{ key: 'h:1', classTsid: 'furniture_bed', dist: 0, inReach: true, taken: { lie: true } }] })?.say === SIT_LIE_TEXT.taken },
    ],
  },
  '/nap': {
    p: [
      `Only on a bed. With none in reach: "${SIT_LIE_TEXT.nothingToNap}" A nap gives you a little mood back.`,
      'In your own home it gives a little energy back too, a bit every 2 minutes, up to a fifth of your energy a day. Lying down gives half as much. Your energy stops running down while you lie or nap.',
    ],
    facts: [
      { say: 'a bit every 2 minutes, up to a fifth of your energy a day', ok: () => REST_ENERGY.napEveryMs === 2 * 60 * 1000 && REST_ENERGY.dayCap === 0.2 },
      { say: 'Lying down gives half as much', ok: () => REST_ENERGY.lieEveryMs === 2 * REST_ENERGY.napEveryMs },
      { say: 'Your energy stops running down while you lie or nap', ok: () => says('js/energy-decay.js', "if (resting) return 'resting';") },
      { say: SIT_LIE_TEXT.nothingToNap, ok: () => seatCommand('nap', { body: STILL, seats: [{ key: 'h:1', classTsid: 'furniture_sofa', dist: 0, inReach: true }] })?.say === SIT_LIE_TEXT.nothingToNap },
      { say: 'A nap gives you a little mood back', ok: () => says('js/features/seats-feature.js', "gainMetabolic(engine.pc, 'mood', step.mood)") },
    ],
  },
  '/stand': {
    p: ['Jumping or walking gets you up too.'],
    facts: [{ say: 'Jumping or walking gets you up too', ok: () => says('game.js', "standFromSeat('jump');", "standFromSeat('walk');") && seatCommand('stand', { seated: { id: 'ground', pose: GROUND_POSE } })?.stand === true }],
  },
  '/dance': {
    p: ['Everyone on your street sees you dance. Walking, jumping, sitting down, opening a menu or typing /dance again stops it. Not on a ladder, in the air, in water or while you are moving.'],
    facts: [
      { say: 'Everyone on your street sees you dance', ok: () => says('js/features/realtime-feature.js', 'danceStep((t - r.danceAt) / 1000)') },
      { say: 'typing /dance again stops it', ok: () => says('js/features/seats-feature.js', "if (mine?.pose === DANCE_POSE) return done({ ok: engine.standPlayer?.('walk')") },
      { say: 'opening a menu', ok: () => says('js/features/seats-feature.js', 's?.pose === DANCE_POSE && engine.seatBody?.().acting') },
    ],
  },
  '/hall': {
    p: ['If you are in more than one group with a hall, it asks which. Halls with an open house are on that list too. [[how:build-a-group-hall|How to build a Group Hall]].'],
    facts: [
      { say: 'it asks which', ok: () => says('js/features/group-hall-social-feature.js', 'title: HALL_TEXT.pickHall,') },
      { say: 'Halls with an open house are on that list too', ok: () => says('js/slash-commands.js', 'the halls open to everyone are listed too') },
    ],
  },
  '/clothing': {
    p: [
      'Type /clothing on its own to list your saved outfits, /clothing <number> (or a saved name) to change into one, or /clothing save [name] to save what you are wearing. /outfit works the same way.',
      'Only your clothes change (hat, glasses, bracelet, coat, shirt, dress, skirt, pants, and shoes). Your current face, hair, and skin stay as they are. Manage your saved outfits anytime in the Character builder (L).',
    ],
    facts: [
      { say: '/outfit works the same way', ok: () => plan('/outfit', {})?.clothing === true && says('js/clothing-sets.js', 'clothing|outfit') },
      { say: 'Only your clothes change', ok: () => says('js/clothing-sets.js', "['hat', 'glasses', 'bracelet', 'coat', 'shirt', 'pants', 'dress', 'skirt', 'shoes']") },
    ],
  },
});

/** The commands the page shows: the game's list as players see it, never an administrator's. */
export const guideCommands = () => commandHelp().filter(([cmd]) => !ADMIN_ONLY.includes(cmd));

/** One part of the guide per command: its line, our lines, then when it says no. */
function commandPart([cmd, what]) {
  const more = COMMAND_MORE[cmd]?.p || [];
  const no = commandRefusals(cmd);
  return {
    h: cmd,
    p: [`${what}.`, ...more, ...(no.length ? ['It says no when:'] : [])],
    ...(no.length ? { list: no.map(refusalLine) } : {}),
  };
}

/** The guide, in guides.mjs's shape (built fresh from the list every time). */
export function commandsGuide() {
  const list = guideCommands();
  return {
    slug: COMMANDS_SLUG,
    question: 'What chat commands can I use?',
    short: 'Chat commands',
    answer: 'Type a command at the start of a chat message, such as /home to go home or /stuck to get unstuck. Here is each one, and when it says no.',
    icon: 'item:bag_butler',
    // Lane hints (live chat 2026-12-13, how to sit with nothing to click): "sit down" and "sit on the ground" find /sit here.
    words: 'chat commands command slash commands slash help stuck unstuck sit sitting down ground floor anywhere lie nap stand clothing outfit outfits wardrobe',
    queries: ['chat commands', 'slash commands', 'commands', 'unstuck', 'sit down', 'sit on the ground', 'clothing', 'outfit'],
    parts: [
      { h: 'How to use them', p: [
        'Start a chat message with the command and send it. It goes to the game, not to the street, so nobody else sees it.',
      ], list: [
        'Type / or /help on its own to see the list in chat.',
        'Hold ? to see it with the keys.',
        `There are ${list.length} commands.`,
      ] },
      ...list.map(commandPart),
      { h: 'Good to know', list: [
        'A few old Glitch commands still answer, as jokes. They are left off this list on purpose.',
        'To go further than home, learn [[skills:teleportation_1|Teleportation]]: its teleport points are on the Map.',
      ] },
    ],
    covers: () => ['people:bag_butler'],
    facts: [
      { say: 'It goes to the game, not to the street', ok: () => says('js/features/slash-commands-feature.js', 'so slash lines are never said aloud.') },
      { say: 'Type / or /help on its own', ok: () => isCommandHelp('/') && isCommandHelp('/help') },
      { say: 'Hold ? to see it with the keys', ok: () => says('js/client-hotkeys.js', "title: 'Chat commands',") },
      { say: `There are ${list.length} commands`, ok: () => guideCommands().length === list.length },
      { say: 'left off this list on purpose', ok: () => Object.keys(COMMAND_HELP_LEFT_OUT).every((c) => !commandHelp().some(([x]) => x === c)) },
      { say: 'its teleport points are on the Map', ok: () => says('js/features/teleportation-feature.js', 'mapCards(') },
      ...list.flatMap(([cmd]) => COMMAND_MORE[cmd]?.facts || []),
      // Each refusal is the game's answer in its case, so its words (and any number in them) are facts.
      ...list.flatMap(([cmd]) => commandRefusals(cmd).map((r) => ({ say: refusalLine(r), ok: () => commandRefusals(cmd).some((x) => refusalLine(x) === refusalLine(r)) }))),
    ],
  };
}

/**
 * The built page against the list: every listed command has its own section, in the list's order,
 * with its line, and nothing else does; no administrator's command is on it. [] when it agrees.
 */
export function checkCommandsPage(html) {
  if (html == null) return [`${COMMANDS_PAGE} is not built (node tools/encyclopedia/build.mjs)`];
  const out = [];
  const shown = [...html.matchAll(/<h2 id="how-\d+">(\/[^<]+)<\/h2>/g)].map((m) => m[1]);
  const want = guideCommands().map(([cmd]) => cmd);
  if (shown.join(' ') !== want.join(' ')) out.push(`the page lists ${shown.join(' ') || 'nothing'}, the game lists ${want.join(' ')}`);
  for (const [cmd, what] of guideCommands()) if (!html.includes(esc(`${what}.`))) out.push(`${cmd}: its line "${what}" is not on the page`);
  for (const cmd of ADMIN_ONLY) if (new RegExp(`${cmd.replace(/[/]/g, '\\/')}(?![a-z_])`).test(html.split('<main')[1] || '')) out.push(`${cmd} is an administrator's command and is on the page`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(PUB, COMMANDS_PAGE);
  const problems = checkCommandsPage(existsSync(file) ? readFileSync(file, 'utf8') : null);
  if (process.argv.includes('--check')) {
    if (problems.length) {
      console.error(`The chat commands guide is stale:\n  ${problems.join('\n  ')}\nRun node tools/encyclopedia/build.mjs`);
      process.exit(1);
    }
    console.log(`The chat commands guide lists the game's ${guideCommands().length} commands.`);
  } else {
    for (const [cmd, what] of guideCommands()) console.log(`${cmd}  ${what}${commandRefusals(cmd).map((r) => `\n    ${refusalLine(r)}`).join('')}`);
  }
}
