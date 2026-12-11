#!/usr/bin/env node
/**
 * The Group Halls page's pictures (public/group-halls/img/, drawn by the groddle/group-halls-picture
 * block from public/group-halls/data.json). Each slot below lists its sources in order of preference;
 * the first that exists is cropped (when the slot says so), scaled to each of WIDTHS and written as
 * lossy WebP (quality 85: website-only pictures, as the map maker's), and sources.json records which
 * shot it came from. A slot with no source left is a marked placeholder on the page until one lands.
 *
 * Sources (every one the game itself, CC0 art only; never footage frames):
 * - walk2:<name>  the second hall walkthrough's shots (<from>/walk2/shots/<name>.png), after the
 *                 hallux fixes: preferred wherever they exist;
 * - walk:<name>   the first walkthrough (<from>/walk/shots/<name>.png), used only where that step
 *                 already looked right;
 * - art:<path>    the hall art lanes' review shots of the solo hall demo (<from>/<path>.png);
 * - own:<name>    this page's own captures (<own>/<name>.png): the solo hall demo's, and the party and
 *                 shop from a third walk on the hire-free integ1209 build, with plainly named test players
 *                 and no cards over the scene.
 *
 *   node tools/group-halls-page/pictures.mjs --from=<halls scratch folder> [--own=<folder>] [--only=slot,slot]
 *   node tools/group-halls-page/pictures.mjs --art   (the page copies of the game's stage and building art)
 *   then node tools/group-halls-page/build-data.mjs
 *
 * Players in the walkthroughs are test players (Zz ...; the third walk's are Fern Willow, Bram Ashby and
 * Cato Reed in the Mossy Hollow Club), the demo's group is the Zebra Club.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const IMG_DIR = join(root, 'public', 'group-halls', 'img');
export const SOURCES_FILE = join(IMG_DIR, 'sources.json');
/** Each picture's widths: a phone's, and the page's widest column at 2x on a small laptop. */
export const WIDTHS = [640, 1200];

/** The slots, in page order: alt words, then sources in order of preference, crop [x, y, w, h] in source px. */
export const SLOTS = [
  { slot: 'hero', alt: 'A finished Meadow group hall: a cream and honey timber shack with the Zebra Club on its name board, its founder at the door.', sources: [{ own: 'hero', crop: [80, 70, 1380, 700] }, { art: 'art1517/shots/meadow-built', crop: [180, 60, 1700, 900] }] },
  { slot: 'group', alt: 'The Groups window with a new group\'s card: its bank, hopper, crest and ID card buttons in a row.', sources: [{ walk2: '09-group-card-extras', crop: [340, 432, 630, 295] }, { walk2: '08-group-made' }, { walk2: '07-make-group-filled' }] },
  { slot: 'lot', alt: 'A roped hall lot in Groddle Forest. The Group Location Marker sign offers Talk to.', sources: [{ walk2: '17-lot-verb-menu' }, { walk: '17-lot-verb-menu' }] },
  { slot: 'claim', alt: 'The claim window: Build a Group-owned Location, the currants it needs, which group it is for, and Claim this project.', sources: [{ walk2: '18-claim-window' }, { walk: '18-claim-window' }] },
  { slot: 'work', alt: 'The first phase\'s window: who claimed it and the time left, items to give, and tool work that needs a skill.', sources: [{ walk2: '23-work-rows-open' }, { walk: '23-work-rows-open' }] },
  { slot: 'phase1-done', alt: 'The first phase is done: Build a Group-owned Location, phase 1 of 2, with each helper\'s share of the work.', sources: [{ walk2: '28-phase-one-done-b' }, { walk: '28-phase-one-done-b' }] },
  { slot: 'phase2', alt: 'The second phase\'s window: cooked dishes to give and kitchen-tool work.', sources: [{ walk2: '30-phase-two-waiting' }, { walk: '30-phase-two-waiting' }] },
  { slot: 'party', alt: 'The moment a hall is finished: confetti over the new hall with two members and a visitor in front, and a note to everyone on the street whose hall it is.', sources: [{ own: 'party' }] },
  { slot: 'built', alt: 'A finished Forest group hall on its lot: a log and stone shack with the Zebra Club on the sign beside it.', sources: [{ art: 'art1314/lot-forest-shack-built' }] },
  { slot: 'hall-street', alt: 'A Forest hall street: the hall building, a log and stone hut with a ladder up its side, and the Bookcase.', sources: [{ art: 'art1314/forest-doonway-level0' }] },
  { slot: 'charter', alt: 'The charter wall: the group\'s founder, the day the hall was built, its upgrades and every member with a title.', sources: [{ walk2: '42-charter-window' }, { walk: '42-charter-window' }] },
  { slot: 'request', alt: 'The Giant\'s Request board: Pot asks the hall to bring 12 Eggs this week.', sources: [{ walk2: '43-request-board' }, { walk: '43-request-board' }] },
  { slot: 'machine-room', alt: 'The Community Machine Room: its sign, five machines, the hall\'s hopper barrel and a notice board.', sources: [{ walk2: '47-machine-room' }, { walk: '47-machine-room' }] },
  { slot: 'hall-room', alt: 'The Hall Room: a beamed, plastered room with the hall\'s starter furniture, the Group Cabinet and the vault.', sources: [{ walk2: '49-hall-room' }, { own: 'hall-room' }] },
  { slot: 'decorate', alt: 'Decorate the hall: the hall\'s own furniture with Place here, what is in the room, and the wallpaper, floor and ceiling.', sources: [{ walk2: '53-placed-hall-table' }, { walk2: '51-decorate-window' }, { walk: '53-placed-hall-table' }] },
  { slot: 'clubhouse', alt: 'A Forest hall street after the Community Garden: the hut has grown into a timber clubhouse.', sources: [{ art: 'art1314/forest-doonway-level1' }] },
  { slot: 'mansion', alt: 'A Forest hall street after the Mining Area: the clubhouse has grown into a mansion with a pillared porch.', sources: [{ art: 'art1314/forest-doonway-level2' }] },
  { slot: 'garden', alt: 'The Community Garden on a hall street: a crop bed the members tend together.', sources: [{ walk2: '54-hall-garden' }, { own: 'garden' }] },
  { slot: 'rocks', alt: 'The Mining Area on a hall street: four rocks for the members to mine.', sources: [{ walk2: '55-hall-rocks' }, { own: 'rocks' }] },
  { slot: 'open-house', alt: 'An open house card on another player\'s screen: the hall is open, come visit, with Not now and Go there.', sources: [{ walk2: '61-visitor-open-house-card' }, { walk: '61-visitor-open-house-card' }] },
  { slot: 'shop', alt: 'The members\' shop boxes by the hall, stocked with planks, earth, dullite and hard bubbles, and a visitor\'s Buy menu on the planks.', sources: [{ own: 'shop' }] },
  { slot: 'crest', alt: 'The crest picker: a shield, a scallop or a pennant, twelve symbols and the crest\'s colours.', sources: [{ own: 'crest' }, { art: 'art1314/room-crest-picker' }] },
  { slot: 'id-card', alt: 'A member\'s group ID card with the group\'s crest.', sources: [{ walk2: '74-desk-id-card', crop: [412, 138, 452, 300] }, { own: 'id-card' }, { art: 'art1314/room-id-card' }] },
  { slot: 'shrine', alt: 'The group\'s shrine on its hall street, on a stone dais under an arch with the crest in its medallion.', sources: [{ own: 'shrine' }, { art: 'art1314/shrine-dais-crest' }] },
];

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));

/** The file a source names, under the halls scratch folder or this page's own captures. */
export function sourcePath(src, from, own) {
  if (src.walk2) return from && join(from, 'walk2', 'shots', `${src.walk2}.png`);
  if (src.walk) return from && join(from, 'walk', 'shots', `${src.walk}.png`);
  if (src.art) return from && join(from, `${src.art}.png`);
  if (src.own) return own && join(own, `${src.own}.png`);
  return '';
}

const kindOf = (src) => ['walk2', 'walk', 'art', 'own'].find((k) => src[k]);

/** Page copies of the game's hall art (the build stages and the buildings), ART_WIDTH wide: the sprites themselves are lossless @2x and @3x, 9 MB for the page's eighteen. */
export const ART_DIR = join(IMG_DIR, 'art');
export const ART_WIDTH = 480;
/** The page copy of a game sprite (its name without the @Nx). */
export const artCopy = (url) => `${String(url).split('/').pop().replace(/@\dx\.webp$|\.webp$/, '')}.webp`;

/** Writes the page copies of `urls` (game paths under public/). */
export function makeArt(urls) {
  mkdirSync(ART_DIR, { recursive: true });
  for (const url of urls) {
    execFileSync('magick', [join(root, 'public', url), '-resize', `${ART_WIDTH}x>`, '-strip', '-quality', '85', '-define', 'webp:method=6', '-define', 'webp:alpha-quality=90', join(ART_DIR, artCopy(url))]);
  }
  console.log(`art: ${urls.length} page copies in public/group-halls/img/art/`);
}

async function main() {
  if (args.art) {
    const { hallArtUrls } = await import('./build-data.mjs');
    makeArt(hallArtUrls());
    return;
  }
  const from = args.from ? String(args.from) : '';
  const own = args.own ? String(args.own) : '';
  if (!from && !own) {
    console.error('give --from=<halls scratch folder> (and --own=<folder> for this page\'s own captures)');
    process.exit(2);
  }
  const only = args.only ? new Set(String(args.only).split(',')) : null;
  mkdirSync(IMG_DIR, { recursive: true });
  const sources = existsSync(SOURCES_FILE) ? JSON.parse(readFileSync(SOURCES_FILE, 'utf8')) : {};
  for (const slot of SLOTS) {
    if (only && !only.has(slot.slot)) continue;
    const src = slot.sources.find((s) => {
      const p = sourcePath(s, from, own);
      return p && existsSync(p);
    });
    if (!src) {
      for (const w of WIDTHS) rmSync(join(IMG_DIR, `${slot.slot}-${w}.webp`), { force: true });
      delete sources[slot.slot];
      console.log(`${slot.slot}: no source yet (placeholder)`);
      continue;
    }
    const file = sourcePath(src, from, own);
    for (const w of WIDTHS) {
      const crop = src.crop ? ['-crop', `${src.crop[2]}x${src.crop[3]}+${src.crop[0]}+${src.crop[1]}`, '+repage'] : [];
      execFileSync('magick', [file, ...crop, '-resize', `${w}x>`, '-strip', '-quality', '85', '-define', 'webp:method=6', join(IMG_DIR, `${slot.slot}-${w}.webp`)]);
    }
    sources[slot.slot] = { from: kindOf(src), shot: src[kindOf(src)] };
    console.log(`${slot.slot}: ${kindOf(src)} ${src[kindOf(src)]}`);
  }
  const ordered = Object.fromEntries(SLOTS.filter((s) => sources[s.slot]).map((s) => [s.slot, sources[s.slot]]));
  writeFileSync(SOURCES_FILE, `${JSON.stringify(ordered, null, 1)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
