#!/usr/bin/env node
/**
 * Creates the Map maker page in Minn (/map-maker/, template "Full-width page"), which is its source
 * from then on: the words are core blocks edited in Minn Admin. The map maker is the players' level
 * builder at /maps/make/ (community maps: research/coverage/community-maps-plan-2026-11-29.md);
 * this page says what it is, who can use it and its rules, shows it (public/map-maker/shots/, taken
 * by tools/map-maker/capture.mjs) and links the demo (/map-maker/demo/, js/builder/maker-demo.js).
 *
 * The one set of figures, a player's map's limits, is the theme's groddle/map-maker-limits block
 * (groddle-afternoon-site src/MapMakerPage.php), drawn from the site's own PLAYER_LIMITS and
 * PlayerMaps::MAX_DRAFTS, whose game twin is public/js/builder/limits.js: no number is typed here.
 * Each picture's address carries its content key (?v=), so a new capture reaches every reader.
 *
 *   MINN_USER=admin MINN_PASS=... node tools/map-maker/to-minn.mjs [--site=https://groddle.localhost] [--dry] [--force]
 *
 * Creates the page once and refuses to overwrite it; --force overwrites it with the words below.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { block, Minn } from '../changelog/to-minn.mjs';
import { p, h, group } from '../restoration/to-minn.mjs';
import { GAME_DIR } from '../repos.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const SITE = String(args.site || 'https://groddle.localhost').replace(/\/$/, '');

export const SLUG = 'map-maker';
export const TITLE = 'Map maker';
export const EXCERPT = 'Make your own streets for Groddle Afternoon with the map maker: from scratch or from any of the game’s streets, with Tiny Speck’s art and your own CC0 art. Try the demo in your browser.';
/** The pictures (public/map-maker/shots/<name>.webp), each 1440 x 900. */
export const SHOTS = Object.freeze(['editor', 'picker', 'walk', 'findings', 'ashomel-rim', 'ashomel-foot', 'ashomel-editor']);

/** A picture's address with its content key. */
export function shotUrl(name) {
  const bytes = readFileSync(join(GAME_DIR, 'public', 'map-maker', 'shots', `${name}.webp`));
  return `/map-maker/shots/${name}.webp?v=${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** A core/image of one picture, with its words for people who can't see it and a caption. */
const shot = (name, alt, caption, { link = '', cls = '' } = {}) => {
  const img = `<img src="${shotUrl(name)}" alt="${esc(alt)}" width="1440" height="900"/>`;
  return block('image', { sizeSlug: 'full', linkDestination: link ? 'custom' : 'none', className: `maker-shot${cls ? ` ${cls}` : ''}` },
    `<figure class="wp-block-image size-full maker-shot${cls ? ` ${cls}` : ''}">${link ? `<a href="${link}">${img}</a>` : img}<figcaption class="wp-element-caption">${caption}</figcaption></figure>`);
};
/** A core/list with a bold lead-in on each point. */
const points = (cls, items) => block('list', { className: cls }, `<ul class="wp-block-list ${cls}">${items.map(([lead, text]) => block('list-item', null, `<li><strong>${lead}</strong> ${text}</li>`)).join('')}</ul>`);
const band = (id, alt, title, inner) => group('section', `band${alt ? ' band-alt' : ''}`, id, [group('div', 'wrap', null, [h(2, title, { id: `${id}-h` }), ...inner])]);
const limits = () => '<!-- wp:groddle/map-maker-limits /-->';

/** The page's blocks. */
export function makerContent() {
  const jump = [['#what', 'What it is'], ['#demo', 'Try the demo'], ['#ashomel', 'Mount Ashomel'], ['#who', 'Who can use it'], ['#rules', 'The rules'], ['#agents', 'With an AI agent']]
    .map(([href, label]) => `<a href="${href}">${label}</a>`).join(' ');
  return [
    group('header', 'masthead', null, [group('div', 'wrap', null, [
      p('kicker', 'Groddle Field Notes · Map maker'),
      h(1, 'Make your own streets'),
      p('lead', 'The map maker is the level builder Groddle Afternoon’s own streets are made with, opened up for players. Start from an empty street or from a copy of any of Tiny Speck’s streets, build with the game’s whole art library and your own art, then walk it as your own character.'),
      p('maker-actions', '<a class="maker-cta" href="/map-maker/demo/">Try the demo</a> <a href="/maps/">Community maps</a> <a href="/maps/agents/">The guide for AI agents</a>'),
      p('jump', jump),
    ])]),
    band('what', false, 'What it is', [
      p('section-lead', 'A map is a few streets of your own: the ground you walk on, the scenery, the signposts between them and what grows there. You make it in your browser, in the same editor the game’s new streets are built with.'),
      shot('editor', 'Hechey Track open in the map maker: the layers on the left, a tall tree selected on the street with its handles, and the tree’s size and place in the inspector on the right.', 'Hechey Track in the map maker, with a tree selected: drag it, resize it, flip it, or send it behind the others.'),
      points('maker-points', [
        ['Start from a street.', 'Copy any of the game’s streets and make it your own, or begin from a template street: meadow, forest, cave and more. A copy says which street it is based on.'],
        ['Build with Tiny Speck’s art.', 'The trees, rocks, hills, houses and signs the game is drawn with, about three thousand pieces, all in the public domain. Search them, place them, layer them.'],
        ['Bring your own art.', 'Upload pictures you made yourself, by hand or with an image generator, or pictures that are already CC0. Each one goes through the same checks as the game’s own new art.'],
        ['Shape the ground.', 'Draw platforms, walls and ladders, and link your streets with signposts.'],
        ['Walk it and check it.', 'Walk your street right in the editor with the game’s own jump. The checker says what a player could not reach and what looks wrong.'],
        ['Play it.', 'Open your map in the game and play it solo, as your own character.'],
      ]),
      group('div', 'maker-pair', null, [
        shot('picker', 'The deco picker in the map maker, searching for tree: theme chips for trees, plants, ground and rocks, and a grid of tree pictures to place.', 'The deco picker: search Tiny Speck’s art library and click to place.'),
        shot('findings', 'The map maker’s findings panel listing warnings and notes about the street, such as a floor whose art stops above the street’s edge.', 'The checker’s findings, each one a click away on the street.'),
      ]),
    ]),
    band('demo', true, 'Try it here', [
      p('section-lead', 'The demo runs the real map maker in your browser, on a copy of Hechey Track, the first street every new player walks. Pan around, select and move the scenery, open the deco picker and place something new, walk it, check it, undo it. No account needed, and nothing is saved: close the tab and it is gone.'),
      shot('walk', 'Walking on the copy of Hechey Track inside the map maker: a Glitch jumping between the forest’s tall trees, with the walking controls at the top.', 'Walking in the editor: the arrow keys walk, Space jumps.', { link: '/map-maker/demo/' }),
      p('maker-actions', '<a class="maker-cta" href="/map-maker/demo/">Open the demo</a>'),
      p('maker-note', 'The demo needs a computer: the map maker does not fit on a phone yet. Saving, uploading art, sharing and playing as your character are for the real map maker; in the demo they say what they would do.'),
    ]),
    band('ashomel', false, 'Mount Ashomel, the first map', [
      p('section-lead', 'The first community map is Mount Ashomel: four tall streets that climb a volcano, past steam vents and lava falls, up to a crater rim over a lake of lava. Every picture in it was made for it, and dedicated to the public domain.'),
      shot('ashomel-rim', 'Mount Ashomel in the game: a Glitch standing on the crater rim, with lava falls pouring into a glowing lava lake behind.', 'Ashomel Rim, the top of the climb, played in the game.'),
      group('div', 'maker-pair', null, [
        shot('ashomel-foot', 'Mount Ashomel in the game: a Glitch on Cindra Foothold’s basalt floor beside a small fire dragon, a steaming vent and a pool of lava.', 'Cindra Foothold, where the climb starts.'),
        shot('ashomel-editor', 'Ashomel Rim open in the map maker: floating basalt ledges with their platforms drawn on them, a ladder, and the street’s settings in the inspector.', 'The same street in the map maker, its ledges and ladder showing.'),
      ]),
    ]),
    band('who', true, 'Who can use it', [
      points('maker-points', [
        ['A few testers, now.', 'The map maker is with a small group of testers first. They make maps and share them with each other to play.'],
        ['Every signed-in player, next.', 'Then it opens to everyone with a Groddle Afternoon account, with a <a href="/maps/">Community maps</a> section where players share their maps, play each other’s, and give the ones they like an up-vote: one each, after playing a map, never on your own. A new player’s first map waits for a quick look before it goes up.'],
        ['Anyone can play.', 'Published maps will be open to play for everyone, with your own character or a fresh one.'],
      ]),
    ]),
    band('rules', false, 'The rules', [
      points('maker-points', [
        ['Everything is CC0.', 'Tiny Speck gave Glitch’s art to the public domain, and maps stay that way: a shared map, and every picture uploaded into it, is dedicated to the public domain (CC0). Upload only art you made yourself or art that is already CC0, and never feed an image generator other games’ art, screenshots or footage.'],
        ['Credit goes with it.', 'A map always shows who made it, and a map started from one of the game’s streets says which street it is based on.'],
        ['Your character is safe.', 'Playing a map is a visit. You arrive as yourself, with your look, level and bags, and nothing you pick up, spend or learn there is saved to your character. No map can hand out quoins or items, and a broken map can’t cost anyone anything.'],
        ['The same jump for everyone.', 'Every map plays with the classic jump, so a map that one player can finish, every player can.'],
      ]),
      p('', 'Maps stay small enough to load quickly on any computer:'),
      limits(),
    ]),
    band('agents', true, 'Build with an AI agent', [
      p('section-lead', 'The map maker is open to every player whose reports have helped the game: send a report from the game, and once it leads to a change, you’re in. Then turn on Agent access in the map maker and get a key for your AI agent. The agent builds in your maps through the same routes you use: lays out streets, uploads pictures made with an image generator, checks the map and gives you a link to play it.'),
      points('maker-points', [
        ['One guide tells the agent everything.', 'Point it at <a href="/maps/agents/">the guide for AI agents</a>: what a map is made of, every route with an example, the art rules, and a worked loop from an empty map to a play link.'],
        ['It works for you, on your maps.', 'A key reaches only your own maps, with the same limits and rules as the map maker. It can never share or publish anything; you do that yourself.'],
        ['Stop it any time.', 'Revoke the key in the map maker and it stops working at once.'],
      ]),
    ]),
    group('div', 'wrap report-foot', null, [
      p('', 'The pictures are the map maker and the game as they are now. Hechey Track and the deco library are Tiny Speck’s art, dedicated to the public domain (CC0). Mount Ashomel’s art was made for the map and dedicated CC0 by its maker.'),
    ]),
  ].join('\n\n');
}

/** Every link on the page (href and src), in order. */
export function makerLinks(content = makerContent()) {
  return [...content.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
}

async function main() {
  const content = makerContent();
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
