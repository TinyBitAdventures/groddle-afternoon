#!/usr/bin/env node
/**
 * Creates the Restored animations page in Minn (/restoration/animations/, a child of the restoration
 * report, template "Full-width page"; Austin 2026-12-10), which is its source from then on: the words
 * are core blocks edited in Minn Admin, and the counts and every card are groddle/anim-showcase blocks
 * drawn from public/restoration/animations/data.json (tools/anim-showcase/build-data.mjs), so an
 * animation restored later shows up with no page edit.
 *
 *   MINN_USER=admin MINN_PASS=... node tools/anim-showcase/to-minn.mjs [--site=https://groddle.localhost] [--dry] [--force]
 *   node tools/anim-showcase/to-minn.mjs --wp=<webroot> [--force]      the same through WP-CLI, no sign-in
 *
 * Creates the page once. If it is already there it is left alone, since it may have been edited
 * since; --force overwrites it with the words below.
 */
import { execFileSync } from 'node:child_process';
import { attrJson, Minn } from '../changelog/to-minn.mjs';
import { group, h, p } from '../restoration/to-minn.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const SITE = String(args.site || 'https://groddle.localhost').replace(/\/$/, '');

export const PATH = '/restoration/animations/';
export const SLUG = 'animations';
export const TITLE = 'Restored animations';
export const TEMPLATE = 'page-wide';
const data = (part) => `<!-- wp:groddle/anim-showcase ${attrJson({ part })} /-->`;
const band = (id, alt, title, inner) => group('section', `band${alt ? ' band-alt' : ''}`, id, [group('div', 'wrap', null, [h(2, title, { id: `${id}-h` }), ...inner])]);

/** The card bands in page order: [band id, data group, heading, lead]. */
export const BANDS = [
  ['styles', 'styles', 'Furniture styles', 'Fish tanks, firefly jars, the Lava Lamp and the rest of the styles Glitch drew as moving pictures. They move like this in your rooms, on Tower floors, in the style picker and through a cabinet’s window.'],
  ['pieces', 'pieces', 'On their own', 'Things that move without a style, like the plain Fireplace’s firelight flickering on its hearth and the rays turning behind a shut Hyperspacetime Portal Door.'],
  ['tools', 'tools', 'Tools', 'The tools Glitch showed working in your hand as you dug or scraped.'],
  ['potions', 'potions', 'Potions', 'Each potion’s own bottle, as it plays when you drink or pour it.'],
  ['powders', 'powders', 'Powders', 'Each powder’s own jar, shaken as you use it.'],
];

/** The page's blocks: our words around the counts and cards drawn from data.json. */
export function animShowcaseContent() {
  const jump = [...BANDS.map(([id, , title]) => [`#${id}`, title]), ['#still', 'What stayed still'], ['#how', 'How they were restored'], ['/restoration/', 'The restoration report']]
    .map(([href, label]) => `<a href="${href}">${label}</a>`).join(' ');
  return [
    group('header', 'masthead', null, [group('div', 'wrap', null, [
      p('kicker', 'Groddle Field Notes · Restoration report'),
      h(1, TITLE),
      p('lead', 'Glitch drew a lot of its things as little Flash animations: a fish swimming round its tank, fireflies in a jar, a potion bottle tipping and pouring. After the game closed, Tiny Speck gave all of that art to the public domain. Groddle Afternoon plays those animations again, drawn frame by frame from Tiny Speck’s own files and played at the speed Glitch played them. Every one is here, moving. Each card links to its page in the Encyclopedia.'),
      data('facts'),
      p('jump', jump),
    ])]),
    ...BANDS.map(([id, part, title, lead], i) => band(id, i % 2 === 1, title, [p('section-lead', lead), data(part)])),
    band('still', BANDS.length % 2 === 1, 'What stayed still', [
      p('section-lead', 'A set of Fireplace styles were meant to move too, and their files have the frames for it. But every frame turned out the same as the first, so there is nothing to play: in Glitch the fire was a piece of its own. These styles stay still in the remake, as their files have them.'),
      data('still'),
    ]),
    band('how', BANDS.length % 2 === 0, 'How they were restored', [
      p('section-lead', 'Each animation was rendered from Tiny Speck’s original Flash file, one frame at a time. Furniture is drawn at three times its size so it stays sharp on today’s screens, and only the part of the picture that moves is kept, so a lamp costs its flame and not its whole picture, and the game draws that part over the still. The tools, potions and powders play the scene their files hold for being used.'),
      p('', 'Glitch advanced every animation one frame per frame of the game, and the game ran at a fixed speed, so these play at that speed too, even the files that were made to run slower.'),
      p('', 'On this page a card loads its frames only when it scrolls into view, and stops while it is off screen or the tab is hidden. With reduced motion turned on, each card shows a still picture instead.'),
    ]),
    group('div', 'wrap report-foot', null, [
      p('', 'The art on this page is Tiny Speck’s, given to the public domain (CC0). The item names and descriptions are from Tiny Speck’s game code. This page fills itself from the game’s records, so an animation restored in a new release appears here on its own.'),
    ]),
  ].join('\n\n');
}

const EXCERPT = 'Every item animation Groddle Afternoon plays again from Tiny Speck’s own Flash files: furniture styles, the Fireplace’s hearth, the Portal Door, tools, potions and powders, each one moving.';

/** --wp: the page made through WP-CLI in the webroot `dir` (the local site, with no admin password to hand). */
function viaWp(dir, content) {
  const wp = (a, input) => execFileSync('wp', [`--path=${dir}`, ...a], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  const ids = (a) => JSON.parse(wp(['post', 'list', '--post_type=page', '--post_status=publish,draft,private,pending', '--fields=ID', '--format=json', ...a]) || '[]').map((r) => String(r.ID));
  const [parent] = ids(['--name=restoration', '--post_parent=0']);
  if (!parent) throw new Error('no restoration page to put this under (tools/restoration/to-minn.mjs makes it)');
  const [found] = ids([`--name=${SLUG}`, `--post_parent=${parent}`]);
  if (found && !args.force) {
    console.log(`page ${found} is already there; left alone (--force overwrites it)`);
    return;
  }
  const fields = [`--post_title=${TITLE}`, `--post_name=${SLUG}`, `--post_parent=${parent}`, '--post_status=publish', `--post_excerpt=${EXCERPT}`, `--page_template=${TEMPLATE}`];
  const id = found ? (wp(['post', 'update', found, '-', ...fields], content), found) : wp(['post', 'create', '-', '--post_type=page', ...fields, '--porcelain'], content);
  console.log(`${found ? 'overwrote' : 'created'} page ${id} at ${PATH}`);
}

async function main() {
  const content = animShowcaseContent();
  if (args.dry) {
    console.log(content);
    return;
  }
  if (args.wp) {
    viaWp(String(args.wp), content);
    return;
  }
  const minn = new Minn(SITE);
  await minn.signIn(process.env.MINN_USER || 'admin', process.env.MINN_PASS || '');
  const parent = (await minn.rest('GET', '/wp/v2/pages?slug=restoration&status=publish,draft,private,pending&context=edit'))[0];
  if (!parent) throw new Error('no restoration page to put this under (tools/restoration/to-minn.mjs makes it)');
  const found = (await minn.rest('GET', `/wp/v2/pages?slug=${SLUG}&parent=${parent.id}&status=publish,draft,private,pending&context=edit`))[0];
  if (found && !args.force) {
    console.log(`page ${found.id} is already there; left alone (--force overwrites it)`);
    return;
  }
  const body = { title: TITLE, slug: SLUG, parent: parent.id, status: 'publish', template: TEMPLATE, excerpt: EXCERPT, content };
  const saved = found ? await minn.rest('POST', `/wp/v2/pages/${found.id}`, body) : await minn.rest('POST', '/wp/v2/pages', body);
  console.log(`${found ? 'overwrote' : 'created'} page ${saved.id} at ${saved.link}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
