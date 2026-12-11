#!/usr/bin/env node
/**
 * Creates the Group Halls page in Minn (/group-halls/, template "Full-width page"), which is its source
 * from then on: the words are core blocks edited in Minn Admin. It walks the whole Group Halls flow
 * step by step, from starting a group to the hall's shrine, and marks which parts are Glitch's and which
 * are new in Groddle.
 *
 * Every figure, list and picture is a theme block (groddle-afternoon-site src/GroupHallsPage.php) drawn
 * from public/group-halls/data.json (tools/group-halls-page/build-data.mjs): groddle/group-halls for the
 * figures, the lots, a lot's phase, the stages, the buildings, the upgrades, the shrine's perks and each
 * step's Glitch and new parts; groddle/group-halls-picture for each picture slot
 * (tools/group-halls-page/pictures.mjs). So no number is typed here, and a new picture reaches the page
 * with a rebuild, not an edit.
 *
 *   MINN_USER=admin MINN_PASS=... node tools/group-halls-page/to-minn.mjs [--site=https://groddle.localhost] [--dry] [--force]
 *
 * Creates the page once and refuses to overwrite it; --force overwrites it with the words below.
 */
import { attrJson, block, Minn } from '../changelog/to-minn.mjs';
import { p, h, group } from '../restoration/to-minn.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const SITE = String(args.site || 'https://groddle.localhost').replace(/\/$/, '');

export const SLUG = 'group-halls';
export const TITLE = 'Group Halls';
export const EXCERPT = 'Build a hall with your group in Groddle Afternoon: claim one of the hall lots, build it together, then make it yours with a hall street, a room to decorate, a machine room, a garden and a mine.';
/** The Encyclopedia's Group Halls guide (lane hallux). */
export const GUIDE = '/encyclopedia/how/build-a-group-hall/';

const data = (attrs) => `<!-- wp:groddle/group-halls ${attrJson(attrs)} /-->`;
const pic = (slot) => `<!-- wp:groddle/group-halls-picture ${attrJson({ slot })} /-->`;
const origins = (step) => data({ part: 'origins', step });
/** A picture with its caption under it. */
const fig = (slot, caption) => group('div', 'gh-fig', null, [pic(slot), p('gh-cap', caption)]);
/** A small part of a step: a heading, its words and its picture. */
const feature = (title, words, slot, caption) => group('div', 'gh-feature', null, [h(3, title), p('', words), ...(slot ? [fig(slot, caption)] : [])]);
const pair = (inner) => group('div', 'gh-pair', null, inner);
const band = (id, alt, title, inner) => group('section', `band${alt ? ' band-alt' : ''}`, id, [group('div', 'wrap', null, [h(2, title, { id: `${id}-h` }), ...inner])]);
const steps = (items) => block('list', { ordered: true, className: 'gh-start' }, `<ol class="wp-block-list gh-start">${items.map((t) => block('list-item', null, `<li>${t}</li>`)).join('')}</ol>`);

/** The bands in page order: id, menu label, heading. */
export const BANDS = [
  ['group', 'Start a group', '1. Start a group'],
  ['lots', 'Find a lot', '2. Find a hall lot'],
  ['claim', 'Claim it', '3. Claim it'],
  ['build', 'Phase 1', '4. Phase 1: build it together'],
  ['finish', 'Phase 2', '5. Phase 2: finish up and party on'],
  ['built', 'Built', '6. The hall is built'],
  ['hall', 'Inside', '7. The hall street and the Hall Room'],
  ['upgrades', 'Upgrades', '8. Upgrades: garden, rocks, clubhouse, mansion'],
  ['together', 'Together', '9. Open house, the shop, the crest and the shrine'],
  ['start', 'How to start', 'How to start'],
];

const bandBody = {
  group: () => [
    p('', 'A hall belongs to a group, so everything starts with one. Open Menu, then Groups, and make a group: a name, a few words about it, and whether anyone can join or only the people you invite. Groups are free. Invite friends standing nearby, or let people find a public group and join.'),
    p('', 'Every group card has its own bank, a crest and member ID cards from the start, so a group feels like a club before it has a hall.'),
    fig('group', 'A new group’s card, with its bank, crest and ID card.'),
    origins('group'),
  ],
  lots: () => [
    p('', 'Hall lots are roped-off plots on streets around Groddle Meadow and Groddle Forest, each with a Group Location Marker sign. Every lot is a different project: each asks for its own things and its own skills, so pick one your group can build. Open a lot below to see all it asks for.'),
    fig('lot', 'A hall lot on Addingfoot Trip, in Groddle Forest. Talk to the sign to see its project.'),
    data({ part: 'lots' }),
    origins('lots'),
  ],
  claim: () => [
    p('', 'Talk to the sign and the claim window shows the project: what it costs to claim, which of your groups it is for, and what the first phase asks for. Any member can claim a lot for their group. The claim window also lists the skills the tool work needs, so you know before the clock starts.'),
    fig('claim', 'The claim window. Glitch’s own words describe the project.'),
    origins('claim'),
  ],
  build: () => [
    p('', 'The first phase has two kinds of rows: things to give and tool work. Anyone on the street can give things, even people outside the group. Tool work needs the right tool and a skill, so share it around. Things that cost more count for more of the total.'),
    p('', 'Nobody can be paid to do tool work. Someone who knows the skill has to do it, so plan which member learns which skill.'),
    p('', 'The first phase has a clock. If it runs out, the lot resets, and everyone who gave gets their things and currants back by mail, the currants of the claim included. Gather things before you claim all the same.'),
    p('', 'The lot shows the work as it goes: stakes and stacked materials, then half walls and a scaffold, then a timber frame. Each region has its own.'),
    data({ part: 'stages' }),
    fig('work', 'Building together: things to give, and tool work that needs a skill.'),
    p('', 'Everything phase 1 asks for on Addingfoot Trip, the lot from our walkthrough:'),
    data({ part: 'phase', lot: '694', phase: 1 }),
    fig('phase1-done', 'Phase 1 done. Each helper sees their share of the work.'),
    origins('phase1'),
  ],
  finish: () => [
    p('', 'The second phase opens a few minutes after the first and has no clock, so the group can take its time. On most lots it asks for cooked dishes and kitchen work. Its tool work needs the skills it names, the same as phase 1.'),
    data({ part: 'phase', lot: '694', phase: 2 }),
    fig('phase2', 'Phase 2 on Addingfoot Trip: dishes to cook and bring.'),
    origins('phase2'),
  ],
  built: () => [
    p('', 'When the last thing goes in, the hall stands on the lot with the group’s name on its sign, there is a small party, and every member gets a card to go straight in. Forest halls and Meadow halls each have their own buildings.'),
    fig('party', 'The hall is finished: a party over the lot.'),
    fig('built', 'A finished Forest hall, the group’s name on the sign beside it.'),
    origins('built'),
  ],
  hall: () => [
    p('', 'Members go in from the lot, straight into the Hall Room, and walk through it out to the hall’s own street. Everyone else can come in during an open house.'),
    fig('hall-street', 'A hall street in Groddle Forest: the hall building and the Bookcase.'),
    pair([
      feature('The charter wall', 'Who founded the group and when, when the hall was built, its upgrades, and every member with a title.', 'charter', 'The charter wall.'),
      feature('The Giant’s Request', 'Each week a Giant asks the hall for something. Every member who brings some is rewarded.', 'request', 'This week Pot wants Eggs.'),
    ]),
    pair([
      feature('The machine room', 'Through the door in the middle of the Hall Room is the group’s Community Machine Room: its machines, its bonus, and a shared hopper members fill together.', 'machine-room', 'The Community Machine Room.'),
      feature('The Bookcase and the Group Cabinet', 'Bind notes into a book and shelve it in the Bookcase for every member to read. The Group Cabinet in the Hall Room holds things for the whole group.', null, ''),
    ]),
    pair([
      feature('The Hall Room', 'The hall’s lobby. You come in from the lot by its left door and go out to the hall street by its right one; the cabinet and the group’s vault are here too.', 'hall-room', 'The Hall Room.'),
      feature('Decorate', 'Members the founder chooses decorate the room with the hall’s own furniture and any furniture from home, and pick its wallpaper, floor and ceiling.', 'decorate', 'Decorating the Hall Room.'),
    ]),
    origins('hall'),
  ],
  upgrades: () => [
    p('', 'A built hall can grow. The founder or an officer starts each upgrade, then every member helps build it, as before but with no claim cost and no clock. First a Community Garden, then a Mining Area. Each one makes the building bigger.'),
    data({ part: 'upgrades' }),
    pair([fig('garden', 'The Community Garden: a crop bed for every member.'), fig('rocks', 'The Mining Area: rocks for the members to mine.')]),
    pair([fig('clubhouse', 'With the garden, the hut grows into a clubhouse.'), fig('mansion', 'With the mine, it becomes a mansion.')]),
    p('', 'Glitch had placeholder art for the hall’s three sizes. Groddle draws its own for each region:'),
    data({ part: 'buildings' }),
    origins('upgrades'),
  ],
  together: () => [
    pair([
      feature('Open house', 'The founder or an officer can open the hall to everyone for a while. Every player online gets a card with Go there.', 'open-house', 'An open house card, as another player sees it.'),
      feature('The members’ shop', 'Shop boxes by the hall let members sell to visitors. Takings can go to the group’s bank.', 'shop', 'The members’ shop.'),
    ]),
    pair([
      feature('The crest and ID card', 'Choose a shape, a symbol and two colours. The crest shows on the hall’s sign, at the shrine and in the Groups window, and every member gets an ID card.', 'crest', 'Choosing the crest.'),
      feature('The shrine', 'Members vote for the group’s Giant, and a shrine to it stands on the hall street. Donations there add to the group’s favor, which unlocks small perks.', 'shrine', 'The group’s shrine, the crest in its arch.'),
    ]),
    pair([
      fig('id-card', 'A member’s ID card, with the group’s crest.'),
      group('div', 'gh-feature', null, [h(3, 'The shrine’s perks'), p('', 'Each perk opens at a level of the group’s favor with its Giant.'), data({ part: 'shrine' })]),
    ]),
    h(3, 'If everyone leaves'),
    p('', 'A hall whose group has no members left stands for 7 days with a “no members” sign. Then the lot opens for a new claim, and what was inside goes to the last member by mail.'),
    origins('together'),
  ],
  start: () => [
    steps([
      'Make or join a group: Menu, then Groups.',
      'Pick a lot from the list above, and gather what its first phase asks for. Make sure someone in your group knows the skills its tool work needs.',
      'Go to the lot, talk to the sign and claim it for your group.',
      'Finish phase 1 before the clock runs out, then phase 2 at your own pace.',
      'Go in, decorate, and start the garden.',
    ]),
    p('', `The Encyclopedia has a guide with every lot: <a href="${GUIDE}">How do I build a Group Hall?</a> Then <a href="/play/">play Groddle Afternoon</a>.`),
  ],
};

/** The page's blocks. */
export function groupHallsContent() {
  const jump = BANDS.map(([id, label]) => `<a href="#${id}">${label}</a>`).join(' ');
  return [
    group('header', 'masthead', null, [group('div', 'wrap', null, [
      p('kicker', 'Groddle Field Notes · Group Halls'),
      h(1, 'Group Halls'),
      p('lead', 'Get a group together, claim a hall lot and build a hall the whole group owns. Then make it yours: a street of your own, a room to decorate, a machine room, a garden and a mine.'),
      p('jump', jump),
      pic('hero'),
      data({ part: 'facts' }),
    ])]),
    group('section', 'band', 'glitch', [group('div', 'wrap', null, [
      h(2, 'Glitch’s halls and ours', { id: 'glitch-h' }),
      p('section-lead', 'Glitch was building group halls when it closed. Tiny Speck wrote the hall projects and drew the lots and placeholder buildings, but the halls’ own streets were never archived. So the way in is Glitch’s, and most of what is past the front door is new. Each step below says which parts came from Glitch and which are new in Groddle.'),
    ])]),
    ...BANDS.map(([id, , title], i) => band(id, i % 2 === 0, title, bandBody[id]())),
    group('div', 'wrap report-foot', null, [
      p('', 'The hall projects, the lot and the placeholder buildings are Tiny Speck’s, from Glitch. Everything marked new was made for Groddle Afternoon, and its art is CC0 too.'),
    ]),
  ].join('\n\n');
}

async function main() {
  const content = groupHallsContent();
  if (args.dry) {
    console.log(content);
    return;
  }
  const minn = new Minn(SITE);
  await minn.signIn(process.env.MINN_USER || 'admin', process.env.MINN_PASS || '');
  const found = await minn.rest('GET', `/wp/v2/pages?slug=${SLUG}&status=publish,draft,private,pending&context=edit`);
  if (found[0] && !args.force) {
    console.log(`page ${found[0].id} is already there; left alone (--force overwrites it)`);
    return;
  }
  const body = { title: TITLE, slug: SLUG, status: 'publish', template: 'page-wide', excerpt: EXCERPT, content };
  const saved = found[0] ? await minn.rest('POST', `/wp/v2/pages/${found[0].id}`, body) : await minn.rest('POST', '/wp/v2/pages', body);
  console.log(`${found[0] ? 'overwrote' : 'created'} page ${saved.id} at ${saved.link}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
