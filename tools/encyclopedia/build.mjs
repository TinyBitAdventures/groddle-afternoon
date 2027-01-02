/**
 * The Groddle Encyclopedia (docs/encyclopedia.md): quests, animals, people,
 * skills, places, achievements and music and sounds from Tiny Speck's game data, each with its
 * status in the remake, cross-linked with each other and with the Item catalog
 * (the Items section, /encyclopedia/items/, written by tools/catalog/build.mjs,
 * which reads the same index; this build leaves that folder to it).
 *
 *   public/encyclopedia/index.html                 the home: search across every section
 *   public/encyclopedia/search.json                every entry (items included), for the search
 *   public/encyclopedia/facts/<section>.json       each page's facts, for the search (#668, search-facts.mjs)
 *   public/encyclopedia/facts/<section>.rows.json  the search rows of the sections kept out of search.json (LAZY_ROWS)
 *   public/encyclopedia/streets/with/              the "Streets with…" lists (#668, street-lists.mjs)
 *   public/encyclopedia/how/                       the "How do I…" guides (#668, guides.mjs, guide-pages.mjs)
 *   public/encyclopedia/<section>/index.html       a section's list, drawn in full
 *   public/encyclopedia/<section>/<id>/index.html  one page per entry
 *   public/encyclopedia/sounds/still-missing/       every sound whose recording is still missing
 *   public/encyclopedia/furniture/                 every piece of furniture and its styles (I431, furniture.mjs)
 *
 *   node tools/encyclopedia/build.mjs          write the files
 *   node tools/encyclopedia/build.mjs --check  exit 1 if any file is stale (tests/encyclopedia.test.js)
 *
 * Words about the original game are Tiny Speck's (GSJS and their CC0 data);
 * words about the remake are ours.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteNav } from '../changelog/build.mjs';
import { ROW_MARK, withRow } from './section-row.mjs';
import { regionPainting } from './region-thumbs.mjs';
import { committedMap, keyAssetUrls, mapTags } from '../data-versions/build.mjs';
import { keyOf as moduleKeyOf, sharedLink } from '../module-keys/build.mjs';
import { EMAIL } from '../contribute/to-minn.mjs';
import { GIANTS, PUB, SECTIONS, giantIcon, loadEncyclopedia, picture, questTakesYouAway, slug as slugOf } from './data.mjs';
import { QUIET, SOUND_GROUPS } from './sounds.mjs';
import { MORE_INDEXES, MORE_PAGES } from './sections.mjs';
import { neverReleased, neverReleasedNote, neverReleasedTag } from './never-released.mjs';
import { CAMERA_LINE, REMAKE_QUESTS, unshippedChip, withRemakeQuests } from './unshipped-quests.mjs';
import { QUEST_SCHEDULE } from '../../public/js/quest-schedule.js?v=91b002a5';
import { tablesForSkill, timeLead, timeTableHtml } from './skill-times.mjs';
import { STATUS, andList, article, badge, cropVars, esc, escInline, fillTooltip, fmt, inRemake, makeParts, pathOf, plainText, sep, statusLabel, tsHtml, verbRow } from './parts.mjs';
import { regionMoreStreets, regionStreetName, streetPage, streetRowsHtml, streetsIndex, streetsWithIt } from './streets.mjs';
import { storePage } from './stores.mjs';
import { convWords, madeFromChain } from './made-from.mjs';
import { otherWays } from '../catalog/build.mjs';
import { STREET_SPIRIT_VARIANTS } from '../../public/js/street-spirits.js?v=b0464e31';
import { subwayPage } from './subway.mjs';
import { MAP_PATH, MAP_TEXT, mapPages, regionMapFromEntry } from './map.mjs';
import { LISTS_PATH, listEntry, listPage, listsIndex, streetLists } from './street-lists.mjs';
import { LOST_PATH, LOST_TEXT, lostAnchor, lostSearchRows, lostStreets, lostStreetsPage } from './lost-streets.mjs';
import { LAZY_ROWS, dropBoilerplate, factsFile, factsPath, pageFacts, rowsFile, rowsPath } from './search-facts.mjs';
import { HOW_PATH, HOW_TITLE, checkGuides, guideEntries, guideFacts, guideHtml, howLinks } from './guides.mjs';
import { checkWalkthroughs, walkthroughFor } from './walkthroughs.mjs';
import { guidePages, guidesIndex, howStrip } from './guide-pages.mjs';
import { tinySpeckText } from '../achievement-overrides.mjs';
import { MEET_MORE, checkMeetMore, whereToMeet } from './where-to-meet.mjs';
import { NEW_STATUS, loadNewItems } from './new-items.mjs';
import { counterNamesThing } from './quest-counters.mjs';
import { cubimalWayLines, loadCubimalWays } from './cubimal-ways.mjs';
import { ALL_PATH, PLANNER_PATH, allPage, planHref, plannerPage, recipeRows, recipeSearch } from './recipes-all.mjs';
import { FURNITURE_PATH, FURNITURE_TEXT, cardCount, furniturePage, furniturePieces, furnitureSearch } from './furniture.mjs';
import { FOODS_PATH, FOODS_TEXT, foodRows, foodsPage, foodsSearch } from './foods.mjs';
import { herdLinesHtml } from './herd-lines.mjs';
import { CUBIMAL_LIKENESS, CUBIMAL_QUEST } from '../../public/js/features/quest-verbs-feature.js?v=9b65e688';
import { CRAB_MAX_BLOCKS, MAKE_A_CRAB_HAPPY } from '../../public/js/crabs.js?v=6bd45320';
import { CAT_FETCH, GOOD_FETCH } from '../../public/js/cat-fetch.js?v=0bd67d82';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = 'encyclopedia';
const SECTION = Object.fromEntries(SECTIONS.map((s) => [s.key, s]));

/* -- What each status means, per kind of entry (our words) -- */

/** Sections whose pages also load encyclopedia/streets.css (streets.mjs, stores.mjs). */

const STATUS_TEXT = {
  quests: {
    source: 'You can do this quest in the remake.',
    rebuilt: 'You can do this quest in the remake. Its place was never archived, so it is rebuilt from recordings of the original.',
    solo: 'You can do this quest in the remake, reworked so you can do it on your own.',
    multiplayer: 'This quest needs other players: you can do it in multiplayer.',
    unbuilt_original: 'Never finished in the original: Tiny Speck’s code has it, but the game never offered it.',
    retired_original: 'Retired in the original: players had it once, then Tiny Speck took it out.',
    staff_only: 'Only Tiny Speck’s staff were ever offered it.',
  },
  animals: {
    source: 'In the remake: you will meet it out in the world.',
    partial: 'Partly in the remake.',
    unbuilt_original: 'Never finished in the original: Tiny Speck’s code has it, but it never appeared in the game.',
  },
  people: {
    source: 'In the remake: you will meet them out in the world.',
    partial: 'Partly in the remake: the remake runs this one as the main shrine of its Giant, without its own art.',
    rebuilt: 'In the remake, rebuilt from recordings of the original.',
    reimagined: 'In the remake, reimagined: too little of the original survives, so it is designed fresh in its spirit.',
    unbuilt_original: 'Never finished in the original: Tiny Speck’s code has it, but it never appeared in the game.',
  },
  skills: {
    source: 'You can learn this skill in the remake.',
    multiplayer: 'You can learn this skill in the remake; what it does needs other players, so it works in multiplayer.',
    reimagined: 'You can learn this skill in the remake. Part of it is reimagined, because not all of the original survives.',
    unbuilt_original: 'Never finished in the original: Tiny Speck’s code has it, but nobody could learn it.',
  },
  places: {
    source: 'Every street of this region is in the remake.',
    partial: 'Some streets of this region are in the remake; the list below marks which.',
    missing: 'None of this region’s streets are in the remake yet.',
  },
  achievements: {
    source: 'You can earn this achievement in the remake.',
    multiplayer: 'You can earn this achievement in multiplayer: it counts things you do with other players.',
    unbuilt_original: 'Never finished in the original: Tiny Speck’s code has it, but nobody could earn it.',
  },
};
const statusText = (section, s) => STATUS_TEXT[section]?.[s] || `${statusLabel(s)}.`;
/** calls1203: a badge asking for more than the game has (data.mjs cantEarnYet), on its pill and its tile. */
const CANT_EARN_PILL = 'Can’t be earned yet';

/** People met only inside a quest's own place (where-to-meet.mjs), set once the data is loaded. */
let PEOPLE_WHERE = {};
// Nudgery II (inventions nudgery-2-fine-touch): a skill Tiny Speck never made says so, not "part of it is reimagined".
const GRODDLE_SKILL_WORDS = 'You can learn this skill in the remake. It is Groddle’s own: Tiny Speck never made it.';
const GRODDLE_QUEST_WORDS = 'You can do this quest in the remake. It is Groddle’s own: Tiny Speck never made it.';
const remakeWords = (e) => ((e.section === 'people' || e.section === 'animals') && e.status === 'source' && PEOPLE_WHERE[e.id]) || (e.section === 'skills' && e.skill?.groddle && GRODDLE_SKILL_WORDS) || (e.section === 'quests' && e.quest?.ours && GRODDLE_QUEST_WORDS) || statusText(e.section, e.status);

/**
 * What a skill does in the remake beyond Tiny Speck's game, in our words (the inventions register
 * names each: tools/inventions/inventions.json). I202: Copy on a note (note-copy).
 */
const SKILL_REMAKE_EXTRA = {
  penmanship_1: 'New in Groddle: with Penpersonship, a working Quill and a sheet of Paper you can copy a note you find, on a street, on the ground, on a Notice Board or in your pack. The copy keeps its first writer, and the note stays where it was for others to find.',
  nudgery_2: 'New in Groddle: in Decorate and Cultivate, a placement grid (Shift+G, in three sizes), guides that show when a piece lines up with another and snap it there (hold Alt to place freely), the arrow keys or a nudge pad to move the piece you picked a pixel at a time, and swapping two pieces of the same kind by dropping one on the other, even in a full yard. Where things may go never changes. Undo, redo and the position readout are for everyone.',
  nudgery_3: 'New in Groddle: after the Steward’s Qualification, filled in and signed at a Bureaucratic Hall, you may arrange your group hall’s rooms as a member even when the group does not let you decorate: move, flip and tilt what is there, never place or pick up. In Decorate, Shift-click pieces or drag a box on empty floor to pick several, then move them together, line them up or space them evenly with one click; tilt small decorations a few degrees; and keep up to three layouts of a room to switch between. Where things may go never changes.',
};

/** The remake's reasons a quest is not solo (quests.json soloReason), in our words. */
const SOLO_REASON = {
  needs_other_players: 'It counts things only other players can do for you.',
  multiplayer: 'It is a game played against or with other players.',
  incomplete_in_source: 'Tiny Speck’s code for it is incomplete.',
  unreachable_in_source: 'Nothing in Tiny Speck’s game ever offered it.',
};

/* -- Page frame -------------------------------------------- */

const FOOT = (p) => `  <footer class="foot">
    <div class="wrap">
      <p>A <a href="https://tinybitadventures.com">fan remake</a> of Tiny Speck’s Glitch · <a href="${p}credits/">Credits</a> · <a href="${p}privacy-policy/">Privacy</a></p>
      <p><a href="${p}">Home</a> · <a href="${p}play/">Play Groddle Afternoon</a> · <a href="${p}encyclopedia/">Encyclopedia</a> · <a href="${p}encyclopedia/items/">Item catalog</a></p>
    </div>
  </footer>`;

const cssKeys = new Map();
/** Cache-bust a section stylesheet under public/ by its content hash, matching tools/module-keys/build.mjs. */
function cssLink(css) {
  if (!css || css.includes('?v=')) return css;
  const stamp = statSync(join(root, 'public', css)).mtimeMs;
  const seen = cssKeys.get(css);
  if (seen?.stamp === stamp) return seen.url;
  const url = `${css}?v=${moduleKeyOf(css, root)}`;
  cssKeys.set(css, { stamp, url });
  return url;
}

// hook: a page whose own module loads game files (encyclopedia/map.js, encyclopedia/planner.js) gets js/data-versions.js and js/data-urls.js first, as script pages do.
const shell = ({ p, title, description, body, script, css, module, hook }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="${esc(description)}" />
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="${p}${sharedLink('restoration/restoration.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('changelog/changelog.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('site/site-nav.css', root)}" />
${script || module || hook ? mapTags(p) : ''}  <script src="${p}${sharedLink('site/theme.js', root)}"></script>
  <link rel="stylesheet" href="${p}${sharedLink('encyclopedia/items/catalog.css', root)}" />
${css ? `  <link rel="stylesheet" href="${p}${cssLink(css)}" />\n` : ''}  <link rel="icon" href="${p}favicon.svg?v=arch" type="image/svg+xml" />
  <link rel="icon" href="${p}favicon.ico?v=arch" sizes="32x32" />
  <link rel="apple-touch-icon" href="${p}apple-touch-icon.png?v=arch" />
${script ? `  <script type="module" src="${p}encyclopedia/encyclopedia.js?v=${moduleKeyOf('encyclopedia/encyclopedia.js', root)}"></script>\n` : ''}${module ? `  <script type="module" src="${p}${module}?v=${moduleKeyOf(module, root)}"></script>\n` : ''}</head>
<body class="notes catalog ency">
${siteNav(p, 'items')}
${ROW_MARK}
${body}
${FOOT(p)}
</body>
</html>
`;

const band = (id, title, inner, { alt = false, lead = '' } = {}) => (inner ? `
    <section class="band${alt ? ' band-alt' : ''} ency-band" aria-labelledby="${id}">
      <div class="wrap">
        <h2 id="${id}">${title}</h2>
${lead ? `        <p class="section-lead">${lead}</p>\n` : ''}        ${inner}
      </div>
    </section>` : '');

const sub = (title, inner) => (inner ? `<h3>${title}</h3>\n        ${inner}` : '');
const paras = (list) => list.map((x) => `<p>${x}</p>`).join('');

/* -- Shared bits of entry pages --------------------------- */

/** The sounds that link to an entry (tools/encyclopedia/sounds.mjs refs), as tiles. */
function soundTiles(key, P, backOf, uniqBy, test = () => true) {
  return uniqBy(backOf(key, (b) => b.from.startsWith('sounds:') && test(b)), (b) => b.from).map((b) => P.tile(b.from));
}

function entryHead(e, P, { kickerExtra = '', subline = '', hero = '', frame = '', pill = '' } = {}) {
  const sec = SECTION[e.section];
  const pic = hero || (e.icon ? P.img(e.icon, 'cat-hero-icon', 144) : '<span class="cat-hero-icon cat-ph" aria-hidden="true"></span>');
  const caption = e.icon?.caption || e.iconCaption || '';
  // Never released in Glitch (never-released.mjs): a tag beside the status and a note under it.
  const nr = neverReleased(e.key);
  return `
  <header class="masthead note-head cat-item-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">${esc(sec.label)}</a>${e.group && e.group !== sec.label && e.group !== `${sec.label} of Ur` ? ` · ${esc(e.group)}` : ''}${kickerExtra}</p>
      </div>
      <div class="cat-hero">
        <div class="cat-hero-frame${frame ? ` ${frame}` : ''}">${pic}</div>
        <div>
          <h1>${esc(e.name)}</h1>
          <p class="cat-plural">${subline || '&nbsp;'}</p>
          <p class="cat-status">${unshippedChip(e.unshipped) ? `<span class="pill st-${esc(e.status)}">${esc(unshippedChip(e.unshipped))}</span>` : e.cantEarn ? `<span class="pill st-missing">${esc(CANT_EARN_PILL)}</span>` : pill ? `<span class="pill st-${esc(e.status)}">${esc(pill)}</span>` : badge(e.status)}${nr ? ` ${neverReleasedTag()}` : ''}${caption ? ` <span class="cat-register">${esc(caption)}</span>` : ''}</p>${nr ? `\n          ${neverReleasedNote(nr)}` : ''}
        </div>
      </div>
    </div>
  </header>`;
}

function remakeBand(e, extra = '', own = '', after = '') {
  const nr = neverReleased(e.key);
  const words = nr ? nr.remake : e.unshipped?.remake || e.cantEarn || own || remakeWords(e);
  return band('remake-h', 'In the remake', `<div class="cat-remake-body"><p class="cat-status-text">${esc(words)}</p>${e.unshipped ? '' : extra}${after}</div>`, { alt: true });
}

function pager(list, i, label) {
  const prev = list[i - 1];
  const next = list[i + 1];
  return `
    <nav class="band note-after" aria-label="More ${esc(label.toLowerCase())}">
      <div class="wrap">
        <div class="note-pager">
          ${prev ? `<a class="note-pager-older" href="../${esc(prev.id)}/" rel="prev"><span>Previous${sep(':')}</span> ${esc(prev.name)}</a>` : '<span></span>'}
          ${next ? `<a class="note-pager-newer" href="../${esc(next.id)}/" rel="next"><span>Next${sep(':')}</span> ${esc(next.name)}</a>` : '<span></span>'}
        </div>
        <p class="note-all"><a href="../">All ${fmt(list.length)} ${esc(label.toLowerCase())}</a> · <a href="../../">Search the encyclopedia</a></p>
      </div>
    </nav>`;
}

/** Verbs, with Tiny Speck's tooltips. */
const verbList = (verbs, name = '') => (verbs.length ? `<dl class="cat-verbs">
${verbs.map((v) => verbRow(v.name, fillTooltip(v.tooltip, { name }))).join('\n')}
        </dl>` : '');

const learnTime = (points) => {
  const sec = Math.round((points || 0) / 10);
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h >= 48) return `${fmt(Math.round(h / 24 * 10) / 10)} days`;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || `${sec} s`;
};

/* -- Builders per section --------------------------------- */

export async function buildEncyclopedia(data = null) {
  const d = data || await loadEncyclopedia();
  // #802: every way to make an item other than a recipe, as the item pages say them (quest steps).
  if (!d.otherMade) d.otherMade = (await otherWays()).otherMade;
  // #1060: how to get each Cubimal (boxes, their odds, the stores and the Gameshow wheel).
  if (!d.cubimalWays) d.cubimalWays = await loadCubimalWays();
  const { entries, items, back } = d;
  const questsJson = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
  const questTitles = Object.fromEntries(Object.entries(withRemakeQuests(questsJson.quests || questsJson)).map(([id, q]) => [id, q?.title || '']));
  PEOPLE_WHERE = whereToMeet(root, [...entries.values()].filter((e) => e.section === 'people').map((e) => e.id), questTitles);
  // Encyclopedia review (2026-12-10): the animals that said only "out in the world" say where too (where-to-meet.mjs MEET_MORE).
  for (const e of entries.values()) if (e.section === 'animals' && MEET_MORE[e.id] && !PEOPLE_WHERE[e.id]) PEOPLE_WHERE[e.id] = MEET_MORE[e.id].words;
  const meetDrift = checkMeetMore();
  if (meetDrift.length) throw new Error(`a where-to-meet line no longer matches the game: ${meetDrift.map((f) => `${f.id} (${f.why})`).join('; ')}`);
  // #912: the items made for Groddle (new-items.mjs; their pages come from tools/catalog/build.mjs). Idea I382: a guide
  // can link one ([[item:groddle_gazette]]), so they are entries for links and tiles too.
  const newItems = await loadNewItems(root, { isGsjsItem: (id) => existsSync(join(root, '..', 'glitch-GameServerJS', 'items', `${id}.js`)) });
  const newPic = (n) => (n.icon ? picture(n.icon) : picture(`assets/sprites/icons/${n.id}.webp`));
  const newInfo = new Map(newItems.map((n) => [n.id, { id: n.id, name: n.name, plural: n.plural, status: NEW_STATUS, icon: newPic(n) }]));
  const info = (key) => {
    if (key.startsWith('item:')) return items.get(key.slice(5)) || newInfo.get(key.slice(5)) || null;
    return entries.get(key) || null;
  };
  const bySection = Object.fromEntries(SECTIONS.map((s) => [s.key, [...entries.values()].filter((e) => e.section === s.key)
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id))]));
  const backOf = (key, test = () => true) => (back.get(key) || []).filter(test);
  const uniqBy = (list, f) => list.filter((x, i, a) => a.findIndex((y) => f(y) === f(x)) === i);

  const files = {};
  const put = (path, html) => { files[path] = withRow(path, html); };

  // #668: the "How do I…" guides check their facts against the game first: a guide that drifted is not written.
  const drift = checkGuides(d);
  if (drift.length) throw new Error(`a How do I guide no longer matches the game: ${drift.map((f) => `${f.slug}: "${f.say}" (${f.why})`).join('; ')}`);
  // Encyclopedia review (2026-12-10): a quest walkthrough (walkthroughs.mjs) that drifted from its room is not written either.
  const walkDrift = checkWalkthroughs();
  if (walkDrift.length) throw new Error(`a quest walkthrough no longer matches the game: ${walkDrift.map((f) => `${f.id}: "${f.say}" (${f.why})`).join('; ')}`);

  // #668: the "Streets with…" lists, before the street pages, which link the lists they are on.
  const { lists, of: listsOf } = streetLists(d, info);
  d.streetListsOf = listsOf;
  if (bySection.streets.some((e) => e.id === 'with')) throw new Error('a street page would take the address of the Streets with… lists');
  if (bySection.streets.some((e) => e.id === 'lost')) throw new Error('a street page would take the address of the Lost streets page');

  // The page frame's parts, for the sections drawn in their own modules (streets.mjs, stores.mjs).
  const kit = { entryHead, band, sub, picture, shell };
  for (const sec of SECTIONS) {
    const list = bySection[sec.key];
    list.forEach((e, i) => {
      const p = '../../../';
      const P = makeParts(p, info, d.nameOf);
      const linkFor = (id) => { const k = d.keyOf(id); return k ? P.href(k) : null; };
      const page = { quests: questPage, animals: creaturePage, people: creaturePage, skills: skillPage, places: placePage, achievements: achievementPage, sounds: soundPage, streets: streetPage, stores: storePage, ...MORE_PAGES }[sec.key];
      // Bands alternate plain and tinted in the order they appear, whichever ones the entry has.
      let nth = 0;
      // #668: a page a guide relies on links it, in a band of its own before the pager.
      const how = band('how-h', HOW_TITLE, howLinks(e.key, d, p));
      const body = (page(e, P, { linkFor, backOf, uniqBy, info, d, kit: { ...kit, p, paras, verbList, learnTime } }) + how + pager(list, i, sec.label))
        .replace(/<(section|nav) class="band(?: band-alt)?/g, (m, tag) => `<${tag} class="band${nth++ % 2 ? ' band-alt' : ''}`);
      const desc = plainText(e.quest?.desc || e.creature?.desc || e.skill?.description || e.ach?.desc || e.desc || e.sound?.moment || '').slice(0, 150);
      // A sound's page loads the encyclopedia's script for its synth stand-in and its players.
      put(`${OUT}/${sec.key}/${e.id}/index.html`, shell({ p, title: `${e.name} · Groddle Encyclopedia`, description: `${desc ? `${desc} ` : ''}${statusLabel(e.status)}.`, body, script: sec.key === 'sounds', css: e.css || sec.css, module: sec.key === 'streets' && e.street.live ? 'encyclopedia/street-live.js' : null }));
    });
    if (sec.key === 'sounds') {
      put(`${OUT}/sounds/index.html`, soundsIndex(sec, list, info, d.nameOf));
      put(`${OUT}/sounds/${STILL_MISSING}/index.html`, stillMissingPage(list, info, d.nameOf));
    } else if (sec.key === 'streets') put(`${OUT}/streets/index.html`, streetsIndex(sec, list, { info, d, kit }));
    else if (MORE_INDEXES[sec.key]) {
      // A section that draws its own list (sections.mjs index: the Wardrobe and Vanity's slots).
      const p = '../../';
      put(`${OUT}/${sec.key}/index.html`, shell({ p, ...MORE_INDEXES[sec.key](sec, list, { P: makeParts(p, info, d.nameOf), p }), script: true, css: sec.css }));
    } else put(`${OUT}/${sec.key}/index.html`, sectionIndex(sec, list, info, d));
  }

  // Players in Global (12-08, 12-09): every recipe A to Z by what it makes, and "What do I need?" (recipes-all.mjs).
  const recipeList = await recipeRows(d, info);
  {
    const p = '../../../';
    const P = makeParts(p, info, d.nameOf);
    const css = `encyclopedia/planner.css?v=${moduleKeyOf('encyclopedia/planner.css', root)}`;
    put(`${ALL_PATH.replace(/^encyclopedia/, OUT)}index.html`, shell({ p, title: 'Every recipe, A to Z · Groddle Encyclopedia', description: `All ${recipeList.length} recipes in the Groddle Afternoon remake by what they make, with the tool, skill, energy and time of each.`, body: allPage(recipeList, d, P, p, info), css, module: 'encyclopedia/planner.js', hook: true }));
    put(`${PLANNER_PATH.replace(/^encyclopedia/, OUT)}index.html`, shell({ p, title: 'What do I need? · Groddle Encyclopedia', description: 'Plan any recipe in the Groddle Afternoon remake: every step, the tools and skills, and a shopping list of what to buy and where.', body: plannerPage(recipeList, d, P, p, info), css, module: 'encyclopedia/planner.js', hook: true }));
  }

  // I431 (report #1184): every piece of furniture and all its styles, with how to get each (furniture.mjs).
  const furniture = await furniturePieces(d, info, newItems);
  const furnitureIcon = info('item:furniture_armchair')?.icon || null;
  {
    const p = '../../';
    put(`${FURNITURE_PATH.replace(/^encyclopedia/, OUT)}index.html`, shell({ p, title: `${FURNITURE_TEXT.title} · Groddle Encyclopedia`, description: `${FURNITURE_TEXT.blurb} ${furniture.length} pieces of the Groddle Afternoon remake.`, body: furniturePage(furniture, { P: makeParts(p, info, d.nameOf), p, d, info }), script: true, css: `encyclopedia/sections.css?v=${moduleKeyOf('encyclopedia/sections.css', root)}` }));
  }

  // I607: every food and energy drink ordered by energy restored (foods.mjs).
  const foods = await foodRows(d, info);
  const foodsIcon = info('item:potians_feast')?.icon || info('item:lemburger')?.icon || info('item:apple')?.icon || null;
  {
    const p = '../../';
    put(`${FOODS_PATH.replace(/^encyclopedia/, OUT)}index.html`, shell({ p, title: `${FOODS_TEXT.title} · Groddle Encyclopedia`, description: `${FOODS_TEXT.blurb} ${foods.length} foods and energy drinks in the Groddle Afternoon remake.`, body: foodsPage(foods, { P: makeParts(p, info, d.nameOf), p, d, info }), css: 'encyclopedia/foods.css', module: 'encyclopedia/foods.js' }));
  }

  // G917 (#445): the Subway System map (subway.mjs), drawn here as the game draws it.
  const subway = await subwayPage({ d, P: makeParts('../../', info, d.nameOf), p: '../../', info });
  put(`${OUT}/subway/index.html`, shell({ p: '../../', title: subway.title, description: subway.description, body: subway.body, css: 'encyclopedia/streets.css' }));

  // I400: the World map and each region's map (map.mjs), drawn here as the game's Map draws them.
  const worldMap = await mapPages({ d, info, shell });
  for (const [path, text] of Object.entries(worldMap.files)) put(path.replace(/^encyclopedia/, OUT), text);

  // #668: the "Streets with…" lists and the page of them all.
  {
    const p = '../../../../';
    const P = makeParts(p, info, d.nameOf);
    for (const l of lists) put(`${OUT}/streets/with/${l.slug}/index.html`, shell({ p, title: `${l.title} · Groddle Encyclopedia`, description: `${l.title}: ${l.rows.length} streets of the Groddle Afternoon remake, by region.`, body: listPage(l, { info, P, how: howLinks(`list:${l.slug}`, d, p) }), css: 'encyclopedia/streets.css', module: l.live ? 'encyclopedia/street-live.js' : null }));
    const p3 = '../../../';
    put(`${OUT}/streets/with/index.html`, shell({ p: p3, title: 'Streets with… · Groddle Encyclopedia', description: 'Every street with a community garden, a shrine, a vendor, a subway station, or a rock, tree, animal or thing to harvest, by region.', body: listsIndex(lists, { P: makeParts(p3, info, d.nameOf), how: howLinks(`page:${LISTS_PATH}`, d, p3) }), css: 'encyclopedia/streets.css' }));
  }

  // #1153: the Lost streets page (lost-streets.mjs). A lost or Start street's old page, and the Places page
  // and region map of a region left with none, forward to its line there.
  const placeOfHub = new Map(bySection.places.map((e) => [String(e.hubId), e]));
  const lostPlaceOfHub = new Map((d.lostPlaces || []).map((x) => [x.hubId, x]));
  const lost = lostStreets(d, (hubId, name) => placeOfHub.get(hubId)?.id || lostPlaceOfHub.get(hubId)?.id || slugOf(name));
  const lostMoves = []; // [old page's key, its anchor on the Lost streets page]
  {
    const p = '../../../';
    const P = makeParts(p, info, d.nameOf);
    const homeKey = d.streetKeyOf(d.streetHome);
    const home = homeKey ? `<a href="${P.href(homeKey)}">${esc(info(homeKey).name)}</a>` : esc(d.streetLabel(d.streetHome));
    const regionHref = (hubId) => (placeOfHub.has(hubId) ? P.href(placeOfHub.get(hubId).key) : null);
    put(`${OUT}/streets/lost/index.html`, shell({ p, title: `${LOST_TEXT.title} · Groddle Encyclopedia`, description: `${lost.count} streets of Tiny Speck’s world that nothing in the Groddle Afternoon remake leads to, by region.`, body: lostStreetsPage(lost, { regionHref, home }), css: 'encyclopedia/streets.css' }));
    for (const x of d.streetsLeftOut) if (x.slug && (x.why === 'no-way-in' || x.why === 'start')) lostMoves.push([`streets:${x.slug}`, lostAnchor(x)]);
    for (const x of d.lostPlaces || []) lostMoves.push([`places:${x.id}`, x.id], [`map:${x.id}`, x.id]);
    for (const [key, anchor] of lostMoves) put(`${OUT}/${key.replace(':', '/')}/index.html`, movedPage(LOST_TEXT.title, `../${key.startsWith('streets:') ? '' : '../streets/'}lost/#${anchor}`));
  }

  // #668: the "How do I…" guides (guides.mjs) and their index.
  const listsBySlug = new Map(lists.map((l) => [l.slug, l]));
  {
    const ctx = { info, lists: listsBySlug, d, makeParts };
    const index = guidesIndex(ctx);
    put(`${HOW_PATH.replace(/^encyclopedia/, OUT)}index.html`, shell({ p: '../../', ...index }));
    for (const [slug, page] of guidePages(ctx)) put(`${HOW_PATH.replace(/^encyclopedia/, OUT)}${slug}/index.html`, shell({ p: '../../../', ...page }));
  }

  // Search: every entry, items included, and the lists.
  // #1174: a cropped picture (the skill art) names its crop by number in `crops`, so the index stays small.
  const crops = [];
  const cropOf = (pic) => { const v = cropVars(pic); return (crops.includes(v) ? crops : (crops.push(v), crops)).indexOf(v); };
  const search = [
    ...guideEntries(info),
    ...[...items.values()].map((it) => ({ s: 'items', id: it.id, n: it.name, st: it.status, ic: it.icon?.src || '', h: pathOf(`item:${it.id}`) })),
    // #912: the items made for Groddle (new-items.mjs; their pages come from tools/catalog/build.mjs), with the
    // register row's own search words (idea I382: "newspaper" finds the Groddle Gazette).
    ...newItems.map((n) => ({ s: 'items', id: n.id, n: n.name, ...(n.search ? { g: n.search } : {}), st: NEW_STATUS, ic: newPic(n)?.src || '', h: pathOf(`item:${n.id}`) })),
    // #842: a street's page names its street (t), so the game's Map opens it by tsid (js/encyclopedia-links.js).
    // Chat 12-04: a project phase carries its names on the project board (b, feats.mjs), so the board's words find it.
    // A section's own search words (e.searchWords: the Wardrobe's aliases and class names) join its group's.
    ...[...entries.values()].map((e) => ({ s: e.section, id: e.id, n: e.name, g: [e.group, e.searchWords].filter(Boolean).join(' '), st: e.status, ic: e.icon?.src || '', ...(e.icon?.crop ? { cr: cropOf(e.icon) } : {}), h: pathOf(e.key), ...(e.section === 'streets' && e.street?.tsid ? { t: e.street.tsid } : {}), ...(e.board?.length ? { b: e.board.join('\n') } : {}) })),
    // Every recipe by what it makes ("lemburger recipe"), opening the result's page at the recipe (recipes-all.mjs).
    ...recipeSearch(recipeList, d, info),
    // I431: the furniture styles page, found by its words and every piece's name (furniture.mjs).
    furnitureSearch(furnitureIcon),
    // I607: foods ordered by energy (foods.mjs).
    foodsSearch(foodsIcon),
    { s: 'lists', id: 'all', n: 'Streets with…', g: 'lists of streets features where to find', st: 'source', ic: '', h: LISTS_PATH, c: lists.length },
    // I400: the World map, found by its own words.
    { s: 'lists', id: 'map', n: MAP_TEXT.title, g: 'map of the world regions streets where is', st: 'source', ic: '', h: MAP_PATH, c: worldMap.count },
    // #1153: the Lost streets page, found by its own words.
    { s: 'lists', id: 'lost', n: LOST_TEXT.title, g: LOST_TEXT.search, st: 'source', ic: '', h: LOST_PATH, c: lost.count },
    // Each lost street by its name, marked lost, opening its line on that page (lost-streets.mjs lostSearchRows).
    ...lostSearchRows(lost),
    ...lists.map(listEntry),
  ];
  // #668: each page's facts, a file per section (search-facts.mjs; the Items section's is the catalog's own).
  const factsOf = new Map();
  for (const e of entries.values()) {
    const html = files[`${OUT}/${e.section}/${e.id}/index.html`];
    if (html) (factsOf.get(e.section) || factsOf.set(e.section, new Map()).get(e.section)).set(e.id, pageFacts(html));
  }
  // The guides' facts are their own words (guides.mjs guideFacts), not read off a page.
  factsOf.set('how', guideFacts({ info, lists: listsBySlug }));
  for (const [section, facts] of factsOf) put(`${OUT}/${factsPath(section)}`, factsFile(section === 'how' ? facts : dropBoilerplate(facts)));
  const sectionKeys = [{ key: 'how', label: HOW_TITLE }, { key: 'items', label: 'Items' }, ...SECTIONS.map(({ key, label }) => ({ key, label }))];
  sectionKeys.splice(sectionKeys.findIndex((s) => s.key === 'streets') + 1, 0, { key: 'lists', label: 'Lists of streets' }, { key: 'lost', label: LOST_TEXT.title });
  sectionKeys.splice(sectionKeys.findIndex((s) => s.key === 'recipes') + 1, 0, { key: 'recipe', label: 'Recipes' });
  sectionKeys.splice(sectionKeys.findIndex((s) => s.key === 'items') + 1, 0, { key: 'furniture', label: FURNITURE_TEXT.title }, { key: 'foods', label: FOODS_TEXT.title });
  const factFiles = Object.fromEntries(['items', ...factsOf.keys()].map((k) => [k, factsPath(k)]));
  // A folded variant's class opens the page it shares (data.mjs foldsOf, #505; js/encyclopedia-links.js).
  const folded = Object.fromEntries([
    ...[...d.folds].filter(([, to]) => items.has(to)).map(([id, to]) => [`items:${id}`, pathOf(`item:${to}`)]),
    ...movedPageKeys(d).map(([key, to]) => [key, pathOf(to)]),
    // #1153: a lost or Start street's old page, and a region left with no street's, fold into the Lost streets
    // page (its old address forwards to the street's or region's own line there).
    ...lostMoves.map(([key]) => [key, LOST_PATH]),
  ].sort(([a], [b]) => a.localeCompare(b)));
  // A folded page keeps its old address, which forwards to the page it shares.
  for (const [key, to] of movedPageKeys(d)) put(`${OUT}/${key.replace(':', '/')}/index.html`, movedPage(entries.get(to).name, `../../${to.replace(':', '/')}/`));
  // The sections whose rows load after the index, like the facts (rowsPath): the game loads search.json for its
  // links to pages, and these are pages it never links (tests/encyclopedia-search-668.test.js keeps it small).
  const rowFiles = Object.fromEntries(LAZY_ROWS.map((k) => [k, rowsPath(k)]));
  for (const k of LAZY_ROWS) put(`${OUT}/${rowsPath(k)}`, rowsFile(search.filter((e) => e.s === k)));
  const eager = search.filter((e) => !LAZY_ROWS.includes(e.s));
  put(`${OUT}/search.json`, `${JSON.stringify({ sections: sectionKeys, statuses: Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])), inRemake: Object.keys(STATUS).filter(inRemake), facts: factFiles, rows: rowFiles, crops, entries: eager, folded }).replace(/\{"s":/g, '\n{"s":')}\n`);
  put(`${OUT}/index.html`, homePage(bySection, items, info, d.nameOf, subway.count, worldMap.count, { count: cardCount(furniture), icon: furnitureIcon }, { count: foods.length, icon: foodsIcon }));

  const keys = committedMap();
  for (const path of Object.keys(files)) if (path.endsWith('.html')) files[path] = keyAssetUrls(files[path], path, keys);
  // The blank stubs left out (data.mjs isBlankStub), per section, items included.
  const leftOut = Object.fromEntries(['items', ...SECTIONS.map((s) => s.key)].map((k) => [k, [...d.stubs.values()].filter((s) => s.section === k)]));
  return { files, counts: Object.fromEntries(SECTIONS.map((s) => [s.key, bySection[s.key].length])), leftOut, data: d };
}

/**
 * The pages folded into another (#505): a person's or creature's copies (data.mjs personFolds) and
 * the People entries of the stores a Street Spirit keeps (data.mjs foldStoreEntries).
 * [its old key, the key of the page it shares].
 */
export function movedPageKeys(d) {
  const people = [...(d.personFolds || [])].map(([id, to]) => [d.keyOf(to), id]).filter(([k]) => k && d.entries.has(k)).map(([k, id]) => [`${k.split(':')[0]}:${id}`, k]);
  return [...people, ...[...(d.movedKeys || [])].filter(([, to]) => d.entries.has(to))];
}

/** An old address that forwards to the page of the thing it is (#505), as the item catalog's folded pages do. */
export function movedPage(name, href) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(name)} · Groddle Encyclopedia</title>
  <meta name="robots" content="noindex" />
  <link rel="canonical" href="${href}" />
  <meta http-equiv="refresh" content="0; url=${href}" />
</head>
<body>
  <p>This page moved: <a href="${href}">${esc(name)}</a>.</p>
</body>
</html>
`;
}

/* -- Quests ------------------------------------------------- */

/** Our words with `{quests:<id>}` links (unshipped-quests.mjs), as HTML. */
function linkWords(text, P, info) {
  return esc(text).replace(/\{([a-z]+:[a-z0-9_]+)\}/g, (m, key) => (info(key) ? `<a href="${P.href(key)}">${esc(info(key).name)}</a>` : esc(key.split(':')[1].replace(/_/g, ' '))));
}

/** What players are told the status means, at the top of a quest Tiny Speck never shipped. */
const UNSHIPPED_ABOUT = {
  unbuilt_original: 'Tiny Speck wrote this quest but never finished it, and players were never offered it.',
  retired_original: 'Players had this quest once, then Tiny Speck retired it.',
  staff_only: 'Only Tiny Speck’s staff were ever offered this quest. Players never had it.',
};

/**
 * The top band of a quest Tiny Speck never shipped (unshipped-quests.mjs): what happened to it, what
 * is missing, whether Groddle has it, the camera line it belongs to, what the reference library keeps
 * (in words only) and, for a never finished one, how to ask for it on the site's Ideas board
 * (/chat/ideas/; the board's new-topic form takes no prefill, so the link opens the board).
 */
/** The seven-part camera quest line, shown on each of its pages (unshipped-quests.mjs CAMERA_LINE). */
function cameraLineHtml(e, P, info) {
  const i = CAMERA_LINE.indexOf(e.id);
  if (i < 0) return '';
  const lead = inRemake(e.status)
    ? `Part ${i + 1} of ${CAMERA_LINE.length}. Tiny Speck wrote these seven camera quests as one line without steps, and Groddle finished them:`
    : `Part ${i + 1} of ${CAMERA_LINE.length}. Tiny Speck wrote them as one line, none of them finished:`;
  return sub('The camera quests', `<p>${lead}</p>
        <ol class="cat-list ency-quest-line">${CAMERA_LINE.map((id) => (id === e.id ? `<li><strong>${esc(e.name)}</strong></li>` : `<li>${linkWords(`{quests:${id}}`, P, info)}</li>`)).join('')}</ol>`);
}

function unshippedBand(e, P, info, p) {
  const u = e.unshipped;
  const lines = [UNSHIPPED_ABOUT[e.status], u.replaced, u.half, u.remake].filter(Boolean).map((t) => `<p>${linkWords(t, P, info)}</p>`);
  const line = cameraLineHtml(e, P, info);
  const refs = u.refs ? sub('Reference', `<p>${linkWords(u.refs, P, info)}</p>`) : '';
  const ask = u.ask ? sub('Ask for this one', `<p>Would you like Groddle to finish this quest? Tell us on the Ideas board: start a topic with the quest’s name, ${esc(e.name)}, so others can add their voice.</p>
        ${P.chips([P.chip('Tell us on the Ideas board', { link: `${p}chat/ideas/`, cls: 'ency-ask' })])}`) : '';
  return band('unshipped-h', inRemake(e.status) ? 'About this quest' : 'Not in Groddle', [lines.join(''), line, refs, ask].filter(Boolean).join('\n        '), { alt: true });
}

function questPage(e, P, { linkFor, backOf, uniqBy, info, d, kit }) {
  const q = e.quest;
  const u = e.unshipped;
  const playable = inRemake(e.status);
  const has = (key) => Boolean(info(key));
  // How to get it.
  const how = [];
  const howTiles = [];
  const seen = new Set();
  const addTile = (key, sub) => { if (!seen.has(key) && has(key)) { seen.add(key); howTiles.push(P.tile(key, { sub })); } };
  const name = (key) => (info(key) ? `<a href="${P.href(key)}">${esc(info(key).name)}</a>` : esc(d.nameOf(key) || key.split(':')[1]));
  /** The key of a class id the quest names, a left-out stub's too (its name shows as plain text). */
  const keyOrStub = (id) => d.keyOf(id) || d.stubKey(id);
  for (const t of q.offerTriggers) {
    if (t.type === 'skill') { how.push(`Offered when you learn ${name(`skills:${t.skill}`)}.`); addTile(`skills:${t.skill}`, 'learn it'); }
    else if (t.type === 'npc') { const k = keyOrStub(t.npc); how.push(`Offered by ${k ? name(k) : esc(t.npc.replace(/_/g, ' '))}.`); if (k) addTile(k, 'talk to them'); }
    else if (t.type === 'quest') { how.push(`Offered after you finish ${name(`quests:${t.quest}`)}.`); addTile(`quests:${t.quest}`, 'finish it first'); }
    else if (t.type === 'achievement') { how.push(`Offered once you earn ${name(`achievements:${t.achievement}`)}.`); addTile(`achievements:${t.achievement}`, 'earn it first'); }
    else if (t.type === 'level') how.push(`Offered once you reach level ${fmt(t.level)}.`);
    else if (t.type === 'xp') how.push(`Offered once you have ${fmt(t.xp)} iMG in all.`);
    else if (t.type === 'region') how.push(`Offered in ${esc(t.region)}.`);
    else if (t.type === 'event') how.push(`Offered when something happens in the game (${esc(t.event.replace(/_/g, ' '))}).`);
    else if (t.type === 'inferred') {
      if (t.quests?.length) { how.push(`Comes after ${andList(t.quests.map((x) => name(`quests:${x}`)))}.`); t.quests.forEach((x) => addTile(`quests:${x}`, 'finish it first')); }
      if (t.level) how.push(`Offered once you reach level ${fmt(t.level)}.`);
    }
  }
  for (const pq of q.prereqQuests) if (!seen.has(`quests:${pq}`)) { how.push(`Needs ${name(`quests:${pq}`)} done first.`); addTile(`quests:${pq}`, 'finish it first'); }
  for (const c of q.prerequisites) {
    const not = c.not ? ' not' : '';
    if (c.condition === 'over_level') how.push(`You need to be over level ${fmt(c.value)}.`);
    else if (c.condition === 'has_skill') { how.push(`You need${not} to know ${name(`skills:${c.value}`)}.`); addTile(`skills:${c.value}`, 'learn it'); }
    else if (c.condition === 'has_achievement') { how.push(`You need${not} to have earned ${name(`achievements:${c.value}`)}.`); addTile(`achievements:${c.value}`, 'earn it first'); }
    else if (c.condition === 'completed_quest') { how.push(c.not ? `Only while you have not done ${name(`quests:${c.value}`)}.` : `You need ${name(`quests:${c.value}`)} done first.`); if (!c.not) addTile(`quests:${c.value}`, 'finish it first'); }
    else if (c.condition === 'over_favor') how.push('You need enough favor with a Giant.');
    else if (c.condition === 'custom_code') {
      const m = /^hours?_after:(?:(\d+):)?([a-z0-9_]+)$/.exec(String(c.value));
      if (m) how.push(`Comes ${m[1] ? `${m[1]} hours` : 'an hour'} after ${has(`quests:${m[2]}`) ? name(`quests:${m[2]}`) : 'the quest before it'}.`);
      else if (/^upgrades:/.test(c.value)) how.push('Needs the Imagination upgrades for walking speed and jumping.');
      else if (c.value === 'rube_traded') how.push('Comes after you trade with the Rube.');
      else if (c.value === 'no_butler') how.push('Only while you do not have a Butler yet.');
    }
  }
  // A quest Tiny Speck never shipped says who gave it (or that nothing did) in place of the default line.
  if (u?.gave) how.unshift(linkWords(u.gave, P, info));
  // One of our own quests says who offers it where its quest names no trigger (REMAKE_QUESTS gave).
  const ours = REMAKE_QUESTS[e.id];
  // A quest paced by js/quest-schedule.js says when it is first offered (Austin 2026-12-19: one or two new a week).
  const opens = QUEST_SCHEDULE[e.id];
  if (opens) how.unshift(`First offered on ${new Date(`${opens}T20:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}.`);
  if (ours?.gave) {
    how.unshift(linkWords(ours.gave, P, info));
    for (const [, key] of ours.gave.matchAll(/\{(people:[a-z0-9_]+)\}/g)) addTile(key, 'it offers it');
  }
  if (!how.length) how.push(q.autoComplete ? 'It starts and finishes by itself as you play.' : 'The game offers it as you play.');

  // Steps.
  // #802: under a step whose item no vendor sells, how it is made, in the item page's words (made-from.mjs).
  const shownMade = new Set();
  const sold = (id) => (d.sellers.get(id) || []).length > 0 || backOf(`item:${id}`, (b) => b.rel === 'sells').length > 0;
  const itemLink = (id, label = d.items.get(id)?.name || d.nameOf(`item:${id}`) || id) => { const k = d.keyOf(id); return k && info(k) ? `<a href="${P.href(k)}">${esc(label)}</a>` : esc(label); };
  const madeWords = { link: itemLink, pluralOf: (id) => d.items.get(id)?.plural || d.items.get(id)?.name || id, tool: (id) => `${article(d.items.get(id)?.name || id)} ${itemLink(id)}` };
  const howMade = (id) => {
    if (!id || !d.items.has(id) || sold(id)) return '';
    // Down the chain only through what cannot be had straight away (sold, or given by a creature, tree, rock or node).
    const chain = madeFromChain(id, { madeOf: (x) => d.otherMade?.get(x), stop: (x) => sold(x) || (d.givers.get(x) || []).length > 0, shown: shownMade });
    // Each line once a page (eight crops make the same Piggy Plop line).
    const lines = chain.map((m) => `<li>${itemLink(m.id)}: ${convWords(m.conv, madeWords)}</li>`).filter((li) => !shownMade.has(li) && shownMade.add(li));
    return lines.length ? `<ul class="cat-list ency-made">${lines.join('')}</ul>` : '';
  };
  /**
   * #937 / #1452: Mini Me, Mini You!'s step, who takes which cubimal (street_spirit.js hasCubimal 880-919, the remake's
   * CUBIMAL_LIKENESS in features/quest-verbs-feature.js). A Butler, Chicks/Chickens, and other non-NPC cubimals take none, as in Glitch.
   */
  const cubimalTakers = (num) => {
    const byCubimal = new Map();
    for (const [who, cubimal] of Object.entries(CUBIMAL_LIKENESS)) byCubimal.set(cubimal, [...(byCubimal.get(cubimal) || []), who]);
    // A character with no page of its own (three of the four Juju Bandits) goes by its GSJS label.
    const gsjsLabel = (id) => {
      const f = join(root, '..', 'glitch-GameServerJS', 'items', `${id}.js`);
      return (existsSync(f) && /^var label = "([^"]+)"/m.exec(readFileSync(f, 'utf8'))?.[1]) || id.replace(/^npc_/, '').replace(/_/g, ' ');
    };
    const pageName = (id) => { const k = keyOrStub(id); return k && (info(k) || d.nameOf(k)) ? name(k) : esc(gsjsLabel(id)); };
    // The three Street Spirit classes share one page; the cubimal is of one region's look.
    const SPIRIT_LOOKS = { street_spirit_firebog: 'Firebog', street_spirit_groddle: 'Groddle', street_spirit_zutto: 'Uralia' };
    const whoName = (id) => (SPIRIT_LOOKS[id] ? `a ${SPIRIT_LOOKS[id]} ${pageName(id)}` : pageName(id));
    const rows = [...byCubimal].map(([cubimal, who]) => ({ cubimal, who, label: d.nameOf(keyOrStub(cubimal) || '') || gsjsLabel(cubimal) }))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((row) => {
        const who = uniqBy(row.who.map(whoName), (x) => x);
        return `<li>${pageName(row.cubimal)}: give it to ${who.length < 2 ? who[0] : `${who.slice(0, -1).join(', ')} or ${who.at(-1)}`}</li>`;
      });
    return `<p>Any ${fmt(num)} different cubimals count, each given to the character it looks like. A Butler takes none. Chicks, Chickens, and other non-NPC cubimals not listed below have no recipient either.</p><ul class="cat-list ency-cubimal-takers">${rows.join('')}</ul>`;
  };
  const steps = q.requirements.map((r) => {
    const parts = [];
    // #937: a counter's class_id is only the quest log's picture: shown, with its count and how it is made, when the step names it.
    const named = r.type !== 'counter' || counterNamesThing(r.desc, d.items.has(r.classId) ? [d.items.get(r.classId).name, d.items.get(r.classId).plural] : [d.nameOf(keyOrStub(r.classId) || '')]);
    let title = escInline(r.desc || '');
    if (r.type === 'item') parts.push(P.tiles([P.tile(d.keyOf(r.classId) || `item:${r.classId}`, { n: r.num, sub: r.remove ? 'handed in' : 'have it' })]));
    else if (r.type === 'make') {
      const recipe = d.recipes[r.recipeKey];
      parts.push(recipe ? P.recipeRow(recipe, { note: r.num > 1 ? `make ${fmt(r.num)}` : '' }) : P.tiles([P.tile(`item:${r.outputClass}`, { n: r.num })]));
    } else if (r.type === 'counter' || r.type === 'flag') {
      if (/^toggle flag/.test(r.desc || '')) title = r.name === 'leave' ? 'Leave when you are done.' : 'Finish what this place asks of you.';
      const k = keyOrStub(r.classId);
      if (k && named) parts.push(P.tiles([P.tile(k, { n: r.type === 'counter' ? r.num : null })]));
      if (q.classTsid === CUBIMAL_QUEST && r.name === 'npcs_given_cubimals') parts.push(cubimalTakers(r.num));
    } else if (r.type === 'currants') parts.push(P.chips([P.currants(r.num, 'ency-chip')]));
    else if (r.classId) { const k = keyOrStub(r.classId); if (k) parts.push(P.tiles([P.tile(k, { n: r.num })])); }
    if (r.type !== 'make' && r.type !== 'currants' && named) parts.push(howMade(r.classId));
    return `<li><p class="ency-step-title">${title || 'Do what the quest asks.'}</p>${parts.join('')}</li>`;
  });
  if (!steps.length && u) steps.push('<li><p class="ency-step-title">Tiny Speck never wrote its steps.</p></li>');
  if (q.timer?.durationSec) steps.push(`<li><p class="ency-step-title">All of it within ${learnTime(q.timer.durationSec * 10)}: a countdown runs from the moment you take the quest, and the quest fails if it runs out.</p></li>`);

  // Where to go.
  const where = [];
  const whereTiles = [];
  // #143: only a quest that really moves you says so (data.mjs questTakesYouAway); a later part played
  // in the room an earlier part opened (Le Miserable, Smuggle the Smuggler) says where it goes on.
  if (questTakesYouAway(q)) where.push('This quest takes you to a place of its own: take it, and the game sends you there.');
  else if (q.instanceRoom) where.push('This quest goes on in the place the quest before it took you to.');
  const back2 = uniqBy(q.endNpcs.map(keyOrStub).filter(Boolean), (x) => x);
  if (back2.length) { where.push(`Hand it in to ${andList(back2.map(name))}.`); back2.forEach((k) => whereTiles.push(P.tile(k, { sub: 'hand it in' }))); }
  // familiar_turnin (inc_quests.js quests_familiar_turnin): the Magic Rock takes what the steps hand in;
  // a quest with nothing to hand in (Legalize It's card is activated from the pack) just ends where you are.
  // A quest nobody could play has no Magic Rock coming to end it: that line is the code's default.
  else if (u && !playable) { /* nothing */ }
  else if (q.familiarTurnin && q.requirements.some((r) => r.type === 'item' && r.remove)) where.push('Hand it in to your Magic Rock, wherever you are.');
  else if (q.familiarTurnin) where.push('Nothing to hand in: when the last step is done, your Magic Rock comes to you with the end of the quest, wherever you are.');

  // Rewards.
  const rw = q.rewards || {};
  const rewards = [];
  if (rw.xp) rewards.push(P.chip(`${fmt(rw.xp)} iMG`, { cls: 'ency-chip-xp' }));
  if (rw.currants) rewards.push(P.currants(rw.currants, 'ency-chip'));
  if (rw.mood) rewards.push(P.chip(`${fmt(rw.mood)} mood`));
  if (rw.energy) rewards.push(P.chip(`${fmt(rw.energy)} energy`));
  for (const f of Object.values(rw.favor || {})) if (f?.giant) rewards.push(P.chip(`${fmt(f.points)} favor with ${esc(GIANTS[f.giant] || f.giant)}`, { pic: picture(giantIcon(f.giant)), link: info(`people:npc_shrine_${f.giant}`) ? P.href(`people:npc_shrine_${f.giant}`) : null }));
  for (const r of Object.values(rw.recipes || {})) rewards.push(recipeChip(r, P, info, d));
  const rewardTiles = [...Object.values(rw.items || {}).map((it) => P.tile(d.keyOf(it.class_tsid) || `item:${it.class_tsid}`, { n: it.count || 1 })),
    ...(q.giveItems || []).map((it) => P.tile(`item:${it.classTsid}`, { n: it.count, sub: 'given when you take it' }))];

  // Leads to.
  const leads = uniqBy(backOf(e.key, (b) => b.rel === 'after'), (b) => b.from)
    .map((b) => P.tile(b.from, { sub: b.from.startsWith('skills:') ? 'you can learn it after' : b.from.startsWith('quests:') ? 'comes next' : '' }));
  const involved = uniqBy(e.refs.filter((r) => ['involves', 'mentions', 'tool', 'needs'].includes(r.rel) && !r.to.startsWith('quests:')), (r) => r.to)
    .map((r) => P.tile(r.to, { sub: r.rel === 'tool' ? 'tool' : r.rel === 'needs' ? 'needed' : '' }));

  const words = [
    sub('The quest', `<div class="cat-desc">${paras(tsHtml(q.desc, linkFor))}</div>`),
    q.offer ? sub('When it is offered', `<div class="ency-talk">${paras(tsHtml(q.offer, linkFor))}</div>`) : '',
    q.completion ? sub('When you finish', `<div class="ency-talk">${paras(tsHtml(q.completion, linkFor))}</div>`) : '',
  ].filter(Boolean).join('\n        ');

  const solo = q.soloReason && SOLO_REASON[q.soloReason] ? `<p>${esc(SOLO_REASON[q.soloReason])}</p>` : '';
  const kinds = [q.isRepeatable && 'repeatable', q.isMultiplayer && 'with other players', q.timer && 'timed'].filter(Boolean);
  // Players in Global (12-09): a quest that asks you to make things links the planner with its numbers (recipes-all.mjs).
  const makes = playable ? (q.requirements || []).filter((r) => r.type === 'make' && r.outputClass && d.items.has(r.outputClass)).map((r) => ({ id: r.outputClass, n: Number(r.num) || 1 })) : [];
  const planLink = makes.length ? `\n        <p class="ency-lead-small ency-plan-link"><a href="${kit.p}${PLANNER_PATH}${planHref(makes)}">What do I need?</a> Plan the ingredients for ${makes.length === 1 ? 'this make' : 'these makes'}, with where to buy them.</p>` : '';
  const howTitle = !u || playable ? 'How to get this quest' : e.status === 'unbuilt_original' ? 'Who would give it' : 'How it was given';
  return `${entryHead(e, P, { subline: kinds.length ? esc(`Quest · ${kinds.join(' · ')}`) : 'Quest' })}
  <main>${u && !playable ? unshippedBand(e, P, info, kit.p) : ''}${band('how-h', howTitle, `<ul class="cat-list">${how.map((h) => `<li>${h}</li>`).join('')}</ul>\n        ${P.tiles(howTiles)}`)}
${band('steps-h', 'Steps', `<ol class="ency-steps">${steps.join('\n          ')}</ol>${planLink}${where.length ? `\n        ${sub('Where to go', `<ul class="cat-list">${where.map((w) => `<li>${w}</li>`).join('')}</ul>${P.tiles(whereTiles)}`)}` : ''}`, { alt: true, lead: q.ours ? 'Each step of this quest, with what it needs.' : 'Each step in Tiny Speck’s words, with what it needs.' })}
${walkBand(e, P, info, kit.p)}
${band('rewards-h', 'Rewards', `${P.chips(rewards)}${P.tiles(rewardTiles)}` || '', {})}
${band('rel-h', 'Linked to this quest', [sub('Comes next', P.tiles(leads)), sub('Things it involves', P.tiles(involved)), sub('Sounds', P.tiles(soundTiles(e.key, P, backOf, uniqBy)))].filter(Boolean).join('\n        '), { alt: true })}
${band('words-h', q.ours ? 'About this quest' : 'In Tiny Speck’s words', `${words}\n        <p class="cat-source">${q.ours ? 'Made for Groddle. Tiny Speck’s game never had this quest.' : 'From Tiny Speck’s game code.'}</p>`)}
${u && !playable ? '' : remakeBand(e, solo, '', cameraLineHtml(e, P, info))}
  </main>`;
}

/**
 * Encyclopedia review (2026-12-10, gap 22): a reward's "Recipe: …" chip links what the recipe makes (catalog_recipes.js
 * by its id, public/assets/content/recipes.json), when that has a page.
 */
function recipeChip(r, P, info, d) {
  const rec = r.class_tsid ? null : Object.values(d?.recipes || {}).find((x) => String(x?.id) === String(r.recipe_id ?? r.id));
  const out = r.class_tsid || rec?.outputs?.[0]?.classTsid;
  const it = out ? info(`item:${out}`) : null;
  return P.chip(`Recipe: ${esc(r.label)}`, it ? { pic: it.icon, link: P.href(`item:${out}`) } : {});
}

/** Encyclopedia review (2026-12-10): the streets a creature or person stands on by the game's own data (where-to-meet.mjs MEET_MORE). */
function meetStreetsHtml(e, P, d, info) {
  const tsids = MEET_MORE[e.id]?.streets?.() || [];
  const rows = [...new Set(tsids.map((t) => d.streetKeyOf?.(t)).filter(Boolean))].map((key) => ({ key, place: d.entries.get(key)?.street?.place, n: 1 }));
  return streetRowsHtml(rows, P, info);
}

/** Encyclopedia review (2026-12-10): a quest's walkthrough (walkthroughs.mjs), our words, in a band after its steps. */
function walkBand(e, P, info, p) {
  const w = walkthroughFor(e.id);
  if (!w) return '';
  const line = (t) => guideHtml(t, { p, info });
  return band('walk-h', 'How to do it', `<ol class="how-steps">${w.steps.map((t) => `<li>${line(t)}</li>`).join('')}</ol>`, { lead: 'Step by step, in our words, from the game as it is today.' });
}

/* -- Animals and people ------------------------------------- */

const REL_WORD = { needs: 'needs it', 'needs-make': 'make it', rewards: 'reward', gives: 'gives it', mentions: 'named', involves: 'involves it', tool: 'tool', giver: 'gives the quest', 'return-to': 'hand in here', after: '', counts: 'counts it' };

function creaturePage(e, P, { linkFor, backOf, uniqBy, info, d }) {
  const c = e.creature;
  const gives = uniqBy(e.refs.filter((r) => r.rel === 'gives'), (r) => r.to).map((r) => P.tile(r.to));
  const sells = (e.store?.offers || []).map((o) => P.tile(`item:${o.classTsid}`, { sub: P.currants(o.price) }));
  const skills = uniqBy(e.refs.filter((r) => r.rel === 'skill'), (r) => r.to).sort((a, b) => a.to.localeCompare(b.to, 'en', { numeric: true })).map((r) => P.tile(r.to));
  const lives = backOf(e.key, (b) => b.rel === 'lives').sort((a, b) => b.streets - a.streets || info(a.from).name.localeCompare(info(b.from).name));
  const totalStreets = lives.reduce((n, b) => n + b.streets, 0);
  const placeChips = lives.map((b) => P.chip(`${esc(info(b.from).name)} <b>${fmt(b.streets)}</b>`, { link: `${P.href(b.from)}`, cls: 'ency-place' }));
  // G1183: the remake's streets that have it, by region, each linking its page; Tiny Speck's region counts when none does.
  const streetsWith = (e.creature ? streetsWithIt(e.id, P, d, info) : '') || meetStreetsHtml(e, P, d, info);
  const quests = uniqBy(backOf(e.key, (b) => b.from.startsWith('quests:')), (b) => b.from).map((b) => P.tile(b.from, { sub: REL_WORD[b.rel] || '' }));
  const comesFrom = uniqBy(backOf(e.key, (b) => b.rel === 'gives' && !b.from.startsWith('quests:')), (b) => b.from).map((b) => P.tile(b.from, { sub: 'can give it' }));
  const achs = uniqBy(backOf(e.key, (b) => b.from.startsWith('achievements:')), (b) => b.from).map((b) => P.tile(b.from, { sub: b.n ? `${fmt(b.n)} times` : '' }));
  // A shrine's other shrines to its Giant; the Street Spirit's regional looks (#505: they share its page, data.mjs foldsOf).
  const spiritLooks = e.id === 'street_spirit';
  const variants = (e.variants || []).map((v) => (info(`item:${v}`) ? P.tile(`item:${v}`) : `<li><span class="ency-tile ency-tile-plain"><span class="ency-tile-pic">${P.img(spiritLooks ? picture(`assets/sprites/icons/${v}.webp`) : null)}</span><span class="ency-tile-name">${esc(spiritLooks ? `${e.name} (${variantWord(v)})` : v.replace(/^npc_shrine_/, '').replace(/_/g, ' '))}</span></span></li>`));
  const shrineGiant = /^npc_shrine_([a-z]+)$/.exec(e.id)?.[1];
  const giantSkills = shrineGiant ? Object.values(d.skills).filter((s) => s.giants?.[shrineGiant]?.primary && info(`skills:${s.classTsid}`)).map((s) => P.tile(`skills:${s.classTsid}`)) : [];
  const desc = c ? tsHtml(c.desc, linkFor) : e.desc ? [esc(e.desc)] : [];
  // #806: the info lines Tiny Speck's own page showed under the description (getDescExtras, as the item
  // catalog lists them: "Piggies produce Plop when fed Crops.", items/npc_piggy.js 2697-2702).
  const extras = c ? (c.extras || []).map((x) => tsHtml(x, linkFor).join(' ')).filter(Boolean) : [];
  const original = c ? `<div class="cat-cols">
        <div>
          ${desc.length ? `<div class="cat-desc">${paras(desc)}</div>` : '<p class="cat-muted">The game code gives it no description.</p>'}${extras.length ? `\n          <ul class="cat-list cat-extras">${extras.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
          <p class="cat-source">From Tiny Speck’s game code.</p>
        </div>
        <dl class="cat-facts">
          <dt>Kind</dt><dd>${esc(e.group)}</dd>
          ${c.plural && c.plural !== c.name ? `<dt>Plural</dt><dd>${esc(c.plural)}</dd>` : ''}
          ${e.itemPage ? `<dt>Item page</dt><dd><a href="${P.href(`item:${e.itemPage}`)}">${esc(e.name)} in the item catalog</a></dd>` : ''}
        </dl>
      </div>` : `<p class="cat-desc">${esc(e.desc || '')}</p><p class="cat-source">A Street Spirit keeps this store on the streets below. What it sells is Tiny Speck’s store ${esc(e.store?.label || '')}, from their game code; the line above is the remake’s.</p>`;
  return `${entryHead(e, P, { subline: esc(SECTION[e.section].one === 'creature' ? e.group.replace(/s$/, '') : e.group) })}
  <main>
    <section class="band cat-original" aria-labelledby="orig-h">
      <div class="wrap">
        <h2 id="orig-h">${c ? 'In Tiny Speck’s game' : 'About this store'}</h2>
        ${original}
      </div>
    </section>
${band('give-h', e.store ? 'What they sell' : 'What it gives', [sells.length ? P.tiles(sells, 'ency-shop') : '', gives.length ? (e.store ? sub('Also gives', P.tiles(gives)) : P.tiles(gives)) : ''].filter(Boolean).join('\n        '), { alt: true, lead: e.store ? 'Prices in currants, as the remake sells them.' : 'The items its game code hands out.' })}
${band('verbs-h', 'What you can do', [verbList(c?.verbs || [], e.name), sub('Skills that change it', P.tiles(skills))].filter(Boolean).join('\n        '), { lead: c?.verbs?.length ? 'Its verbs, with Tiny Speck’s tooltips.' : '' })}
${band('where-h', 'Where to find it', streetsWith || (placeChips.length ? `<p class="ency-lead-small">On ${fmt(totalStreets)} street${totalStreets === 1 ? '' : 's'} in ${fmt(lives.length)} region${lives.length === 1 ? '' : 's'}, by the 2012 map and the streets’ own files.</p>${P.chips(placeChips)}` : ''), { alt: true })}
${band('rel-h', 'Quests and achievements', [sub('Quests', P.tiles(quests)), sub('Achievements', P.tiles(achs)), sub('Sounds', P.tiles(soundTiles(e.key, P, backOf, uniqBy))), sub('Where it comes from', P.tiles(comesFrom)), sub('The Giant', P.tiles(uniqBy(backOf(e.key, (b) => b.from.startsWith('giants:')), (b) => b.from).map((b) => P.tile(b.from)))), sub('Skills this Giant favors', P.tiles(giantSkills)), sub(spiritLooks ? 'How it looks in other regions' : 'Other shrines to this Giant', P.tiles(variants))].filter(Boolean).join('\n        '))}
${cubimalRemake(e, P, info, d)}
  </main>`;
}

/**
 * #1060: a Cubimal never roams the world: its In the remake band names the box, its odds, the stores
 * that sell the box and the Gameshow wheel (cubimal-ways.mjs), never the Animals line "you will meet
 * it out in the world". A Cubimal in the remake with none of those fails the build.
 */
function cubimalRemake(e, P, info, d) {
  if (!e.id.startsWith('npc_cubimal_') || e.status !== 'source') return remakeBand(e, herdLinesHtml(e.key, d));
  const ways = d.cubimalWays?.get(e.id) || [];
  if (!ways.length) throw new Error(`${e.key}: a Cubimal in the remake, but no box, store or wheel gives it (tools/encyclopedia/cubimal-ways.mjs)`);
  const link = (key, name) => (info(key) ? `<a href="${P.href(key)}">${esc(name)}</a>` : esc(name));
  const nameOf = (key) => d.nameOf(key) || key.split(':').pop();
  const lines = cubimalWayLines(ways, { link, nameOf });
  const words = ways.some((w) => w.kind === 'box') ? 'In the remake: it comes out of a Cubimal box, never out in the world.' : 'In the remake: a vendor sells it; it never roams the world.';
  return remakeBand(e, `<h3>How to get it</h3><ul class="cat-list">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>`, words);
}

/** A regional Street Spirit's region (js/street-spirits.js: street_spirit_zutto rises in Uralia), else its class word. */
export const variantWord = (id) => Object.values(STREET_SPIRIT_VARIANTS).find((v) => v.classTsid === id)?.region || id.split('_').pop().replace(/^./, (c) => c.toUpperCase());

/* -- Skills --------------------------------------------- */

function skillPage(e, P, { linkFor, backOf, uniqBy, info, d }) {
  // Encyclopedia review (2026-12-10): the Imagination upgrades that need this skill, as the cards link back to it.
  const cards = uniqBy(backOf(e.key, (b) => b.rel === 'needs-skill' && b.from.startsWith('imagination:')), (b) => b.from).map((b) => P.tile(b.from));
  const s = e.skill;
  const giants = Object.entries(s.giants || {}).sort((a, b) => b[1].primary - a[1].primary)
    .map(([g, v]) => P.chip(`${esc(GIANTS[g] || g)}${v.primary ? ' (primary)' : ''}`, { pic: picture(giantIcon(g)), link: info(`giants:${g}`) ? P.href(`giants:${g}`) : info(`people:npc_shrine_${g}`) ? P.href(`people:npc_shrine_${g}`) : null }));
  const needs = uniqBy(e.refs.filter((r) => ['needs-skill', 'after'].includes(r.rel)), (r) => r.to).map((r) => P.tile(r.to, { sub: r.to.startsWith('quests:') ? 'finish it first' : r.to.startsWith('achievements:') ? 'earn it first' : 'learn it first' }));
  const unlocks = uniqBy(backOf(e.key, (b) => b.rel === 'needs-skill' && b.from.startsWith('skills:')), (b) => b.from).map((b) => P.tile(b.from));
  const quests = uniqBy([...e.refs.filter((r) => r.rel === 'opens').map((r) => ({ from: r.to })), ...backOf(e.key, (b) => b.from.startsWith('quests:'))], (b) => b.from)
    .map((b) => P.tile(b.from, { sub: 'offered when you learn it' }));
  const recipes = uniqBy(e.refs.filter((r) => r.rel === 'recipe'), (r) => r.to).map((r) => P.tile(r.to, { sub: 'you can make it' }));
  const creatures = uniqBy(backOf(e.key, (b) => b.rel === 'skill'), (b) => b.from).map((b) => P.tile(b.from));
  const chips = [P.chip(`Learn time ${learnTime(s.pointCost)}`, { cls: 'ency-chip-xp' }), s.requiresLevel ? P.chip(`Level ${fmt(s.requiresLevel)} or more`) : '', P.chip(esc(e.group))].filter(Boolean);
  const own = Boolean(s.remake);
  // G956: how long each go takes at each rank, and with each speed card (skill-times.mjs).
  const times = tablesForSkill(e.id);
  return `${entryHead(e, P, { subline: esc(`${e.group} skill`) })}
  <main>
    <section class="band cat-original" aria-labelledby="orig-h">
      <div class="wrap">
        <h2 id="orig-h">${own ? 'About this skill' : 'In Tiny Speck’s game'}</h2>
        ${P.chips(chips)}
        ${s.description ? `<div class="cat-desc">${paras(tsHtml(s.description, linkFor))}</div>` : ''}
        ${s.learned ? `<h3>When you learn it</h3><div class="ency-talk">${paras(tsHtml(s.learned, linkFor))}</div>` : ''}
        ${giants.length ? `<h3>Giants</h3>${P.chips(giants)}` : ''}
        <p class="cat-source">${s.groddle ? 'Groddle’s own skill: Tiny Speck never made it, so its words are the remake’s.' : own ? 'Its words are the remake’s: the original’s did not survive.' : 'From Tiny Speck’s game code.'} The learn time is how long it takes in the remake, before Better Learning.</p>
      </div>
    </section>
${times.length ? band('time-h', 'How long it takes', times.map((t) => timeTableHtml(t, P, info, { skill: e.id })).join('\n        '), { lead: timeLead(times) }) : ''}${band('needs-h', 'What it needs', P.tiles(needs) || '<p class="cat-muted">Nothing: anyone can learn it.</p>', { alt: true })}
${band('opens-h', 'What it opens', [sub('Skills', P.tiles(unlocks)), sub('Imagination upgrades', P.tiles(cards)), sub('Quests', P.tiles(quests)), sub('Things you can make with it', P.tiles(recipes)), sub('Creatures and people it changes', P.tiles(creatures))].filter(Boolean).join('\n        '))}
${remakeBand(e, (SKILL_REMAKE_EXTRA[e.id] ? `<p>${esc(SKILL_REMAKE_EXTRA[e.id])}</p>` : '') + herdLinesHtml(e.key, d))}
  </main>`;
}

/* -- Places ------------------------------------------------ */

/**
 * I1636: a region's page opens with its Map painting (region-thumbs.mjs regionPainting), its name on it, the way to
 * its map and what it has, counted from its streets as the lists below are. '' for a region with no painting.
 */
function regionHead(e, P, inCount, lives) {
  const art = regionPainting(e.id, e.icon);
  if (!art) return '';
  const p = '../../../';
  const one = (n, name, many) => (n ? `<li><b>${fmt(n)}</b> ${n === 1 ? name : many}</li>` : '');
  const count = (f) => new Set(e.streets.map(f).filter(Boolean)).size;
  const facts = [
    one(e.streets.length, 'street', 'streets'),
    one(count((st) => st.store), 'kind of vendor', 'kinds of vendor'),
    one(count((st) => st.shrine), 'Giant with a shrine', 'Giants with a shrine'),
    one(lives.filter((r) => r.to.startsWith('animals:')).length, 'kind of animal', 'kinds of animal'),
    one(e.streets.filter((st) => st.subway).length, 'subway station', 'subway stations'),
  ].filter(Boolean);
  const caption = e.iconCaption && !/^Glitch had no/.test(e.iconCaption) ? e.iconCaption : 'Painted for the remake’s Map; Glitch drew no picture of this region.';
  return `
  <header class="masthead note-head cat-item-head region-head">
    <div class="wrap">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Places</a> · ${esc(e.group)}</p>
      <div class="region-banner">
        <img class="region-art" src="${p}${esc(art.x1)}" srcset="${p}${esc(art.x1)} 760w, ${p}${esc(art.x2)} 1520w" sizes="(max-width: 1180px) 100vw, 1120px" alt="" width="760" height="460" fetchpriority="high" />
        <div class="region-words"><h1>${esc(e.name)}</h1><p>Region on the map${inCount < e.streets.length ? ` · ${fmt(inCount)} of ${fmt(e.streets.length)} streets in the remake` : ''}</p></div>
        <a class="region-go" href="${regionMapFromEntry(e.id)}">See it on the map</a>
      </div>
      <ul class="region-facts">${facts.join('')}</ul>
      <p class="region-note">${inRemake(e.status) && e.status === 'source' ? '' : `${badge(e.status)} `}${esc(caption)}</p>
    </div>
  </header>`;
}

function placePage(e, P, { info, d, backOf, uniqBy }) {
  const lives = e.refs.filter((r) => r.rel === 'lives').sort((a, b) => b.streets - a.streets || b.n - a.n);
  const who = lives.filter((r) => !r.to.startsWith('item:')).map((r) => P.tile(r.to, { sub: `on ${fmt(r.streets)} street${r.streets === 1 ? '' : 's'}` }));
  const things = lives.filter((r) => r.to.startsWith('item:')).map((r) => P.tile(r.to, { n: null, sub: `${fmt(r.n)} in all` }));
  const storeKey = (store) => [...d.entries.values()].find((x) => x.storeName === store)?.key || null;
  const streets = e.streets.map((st) => {
    const chips = [];
    if (st.store) { const k = storeKey(st.store); chips.push(P.chip(esc(`${st.store} vendor`), { pic: info('item:street_spirit')?.icon, link: k ? P.href(k) : null })); }
    if (st.shrine) chips.push(P.chip(esc(`Shrine to ${GIANTS[st.shrine] || st.shrine}`), { pic: picture(giantIcon(st.shrine)), link: info(`people:npc_shrine_${st.shrine}`) ? P.href(`people:npc_shrine_${st.shrine}`) : null }));
    if (st.subway) chips.push(P.chip('Subway station'));
    for (const b of uniqBy(backOf(e.key, (x) => x.rel === 'street-music' && x.anchor === st.tsid), (x) => x.from)) chips.push(P.chip(`Music: ${esc(info(b.from).name)}`, { pic: info(b.from).icon, link: P.href(b.from) }));
    for (const [id, n] of Object.entries(st.counts).sort((a, b) => b[1] - a[1])) {
      if (id === 'street_spirit' || id === 'garden') continue;
      const k = d.keyOf(id);
      const it = k ? info(k) : null;
      if (it) chips.push(P.chip(`${esc(it.name)}${n > 1 ? ` <b>${fmt(n)}</b>` : ''}`, { pic: it.icon, link: P.href(k) }));
    }
    // I400: a street with a page links its spot on the region's map.
    const k = d.streetKeyOf?.(st.tsid);
    const onMap = k ? ` · <a class="ency-on-map" href="${regionMapFromEntry(d.entries.get(k).street.place.slice('places:'.length), d.entries.get(k).id)}">On the map</a>` : '';
    return `<li id="${esc(st.tsid)}" class="ency-street"><p class="ency-street-name"><span class="dot st-${st.inRemake ? 'source' : 'missing'}" aria-hidden="true"></span>${regionStreetName(st, P, d)}${st.inRemake ? '' : ' <span class="cat-muted">(not in the remake yet)</span>'}${onMap}</p>${P.chips(chips)}</li>`;
  });
  const inCount = e.streets.filter((x) => x.inRemake).length;
  const head = regionHead(e, P, inCount, lives) || entryHead(e, P, { subline: esc(`Region on the map · ${fmt(e.streets.length)} streets, ${fmt(inCount)} in the remake`) });
  return `${head}
  <main>
${band('who-h', 'Who and what lives here', [P.tiles(who), sub('Trees, rocks and more', P.tiles(things))].filter(Boolean).join('\n        '), { lead: 'Counts from the streets’ own files.' })}
${band('streets-h', 'Streets', `<ul class="ency-streets">${streets.join('\n          ')}</ul>${regionMoreStreets(e, P, d)}`, { alt: true, lead: `As the 2012 map named them, with each street’s vendor, shrine, animals, trees, rocks and music of its own. A street’s name opens its own page. <a class="ency-on-map" href="${regionMapFromEntry(e.id)}">The map of ${esc(e.name)}</a> draws them all.` })}
${band('music-h', 'Music and sounds', [sub('Region music', P.tiles(soundTiles(e.key, P, backOf, uniqBy, (b) => b.rel === 'region-music'))), sub('Street music', P.tiles(soundTiles(e.key, P, backOf, uniqBy, (b) => b.rel === 'street-music'))), sub('Sounds on its streets', P.tiles(soundTiles(e.key, P, backOf, uniqBy, (b) => b.rel === 'plays-in')))].filter(Boolean).join('\n        '), { lead: 'The music the remake plays here, and the sounds of its streets.' })}
${remakeBand(e)}
  </main>`;
}

/* -- Achievements --------------------------------------------- */

/**
 * A tip where Tiny Speck's words leave players stuck (ours; Austin 2026-12-22: the badge says "heard the LEAST
 * recently" and never that the crab must know enough blocks first). The number is the game's own (js/crabs.js).
 */
const ACHIEVEMENT_TIPS = Object.freeze({
  [MAKE_A_CRAB_HAPPY]: `Tip: the same crab first has to remember at least ${CRAB_MAX_BLOCKS - 1} different Musicblocks. After that, play it the one it heard longest ago. Each crab only counts the tunes you play it yourself, and any Musicblocks will do: you never need Musicblock SB-1 or GNG. A crab gives its big gift at most once a game day.`,
  [GOOD_FETCH]: `How to get it: in the Giant Living Room, carry the tennis ball up to the giant cat. It bats the ball away ${CAT_FETCH.throws} times. Bring it back once more and the cat naps on it: everyone who gave it the ball in that round gets the badge.`,
});

function achievementPage(e, P, { linkFor, backOf, uniqBy, info, d }) {
  const a = e.ach;
  const ours = e.status === 'new_remake';
  const counts = uniqBy(e.refs.filter((r) => r.rel === 'counts'), (r) => r.to).map((r) => P.tile(r.to, { sub: r.n > 1 ? `${fmt(r.n)} times` : '' }));
  const rw = a.rewards || {};
  const rewards = [];
  if (rw.xp) rewards.push(P.chip(`${fmt(rw.xp)} iMG`, { cls: 'ency-chip-xp' }));
  if (rw.currants) rewards.push(P.currants(rw.currants, 'ency-chip'));
  if (rw.mood) rewards.push(P.chip(`${fmt(rw.mood)} mood`));
  if (rw.energy) rewards.push(P.chip(`${fmt(rw.energy)} energy`));
  if (rw.favor?.giant) rewards.push(P.chip(`${fmt(rw.favor.points)} favor with ${esc(GIANTS[rw.favor.giant] || rw.favor.giant)}`, { pic: picture(giantIcon(rw.favor.giant)) }));
  for (const r of Object.values(rw.recipes || {})) rewards.push(recipeChip(r, P, info, d));
  const needed = uniqBy(backOf(e.key), (b) => b.from).map((b) => P.tile(b.from, { sub: b.from.startsWith('skills:') ? 'you can learn it after' : 'comes after' }));
  return `${entryHead(e, P, { subline: esc(`${e.group} achievement${a.isSecret ? ' · secret' : ''}`) })}
  <main>
    <section class="band cat-original" aria-labelledby="orig-h">
      <div class="wrap">
        <h2 id="orig-h">${ours ? 'About this badge' : 'In Tiny Speck’s game'}</h2>
        <div class="cat-desc">${paras(tsHtml(tinySpeckText(a.classTsid, 'desc', a.desc), linkFor))}</div>
        ${a.statusText ? `<div class="ency-talk">${paras(tsHtml(tinySpeckText(a.classTsid, 'statusText', a.statusText), linkFor))}</div>` : ''}
        <p class="cat-source">${ours ? 'Groddle’s own badge: Tiny Speck’s game never had it.' : 'From Tiny Speck’s game code.'}</p>
      </div>
    </section>
${band('counts-h', 'What it counts', P.tiles(counts), { alt: true })}
${band('rewards-h', 'Rewards', P.chips(rewards))}
${band('rel-h', 'What it opens', P.tiles(needed), { alt: true })}
${remakeBand(e, ACHIEVEMENT_TIPS[e.id] ? `<p>${esc(ACHIEVEMENT_TIPS[e.id])}</p>` : '')}
  </main>`;
}

/* -- Music and sounds ------------------------------------------- */

const STILL_MISSING = 'still-missing';
/** A sound of the original whose recording is still missing (the Still missing page and its counts). */
export const stillMissing = (e) => e.section === 'sounds' && !e.sound.remakeOnly && !e.sound.original && e.status !== 'snd_silent' && !e.sound.withheld && e.sound.known?.kind !== 'found';
const SOUND_LICENCE = 'Every recording here is Tiny Speck’s own: the sounds as their game played them, and the music they published for everyone to download. A synth stand-in is a short tone the remake makes itself.';
const SOUND_MEANS = {
  snd_original: 'Tiny Speck’s own recording plays.',
  snd_standin: 'Another recording plays in its place.',
  snd_synth: 'A short tone the remake makes itself plays in its place.',
  snd_silent: 'Nothing plays, as in the original.',
  snd_missing: 'Nothing plays yet, and the original recording is still missing.',
};
const SOUND_STATUSES = Object.keys(SOUND_MEANS);
const askBox = (p) => `<div class="snd-ask"><p>Have this sound? Email <a href="mailto:${EMAIL}">${EMAIL}</a>.</p><p>The <a href="${p}contribute/">Contribute</a> page says what else helps.</p></div>`;
const stop = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);
let synthUrl = null;
/** The synth module's keyed address, for the stand-in's Play button (encyclopedia.js imports it on the first press). */
const synthModule = () => (synthUrl ||= `js/synth-sfx.js?v=${moduleKeyOf('js/synth-sfx.js', root)}`);

/** How a sound's stand-in recording is named: the sound it belongs to, a downloads-page title, or its name. */
function standinWords(f, P, info) {
  if (f.key) {
    const k = `sounds:${f.key.toLowerCase()}`;
    return `the ${info(k) ? `<a href="${P.href(k)}">${esc(info(k).name)}</a>` : esc(f.key)} recording`;
  }
  return f.downloads ? `“${esc(f.title)}” from Tiny Speck’s downloads page` : `“${esc(f.title)}”`;
}

/** The players for what plays now: one per recording, or the synth stand-in's button. */
function soundPlayers(e, p, info) {
  const s = e.sound;
  if (s.recipe) return `<ul class="snd-players"><li class="snd-player"><button type="button" class="snd-synth" data-synth="${esc(s.recipe)}" data-synth-module="${p}${synthModule()}" hidden>Play the synth stand-in</button></li></ul>`;
  if (!s.files.length) return '';
  const label = (f) => {
    const owner = s.standins.find((x) => x.file === f);
    if (owner?.key && info(`sounds:${owner.key.toLowerCase()}`)) return info(`sounds:${owner.key.toLowerCase()}`).name;
    if (owner?.title) return owner.title;
    return e.name;
  };
  return `<ul class="snd-players">${s.files.map((f) => `<li class="snd-player"><span class="snd-player-name">${esc(label(f))}</span> <audio controls preload="none" src="${p}${esc(f)}"></audio></li>`).join('')}</ul>`;
}

/** Where a sound plays, in a few words (the Still missing list). */
function soundFor(e, info) {
  const s = e.sound;
  if (s.moment) return s.moment;
  const parts = [
    ...s.where.things.map((t) => (t.key ? info(t.key)?.name : t.name)).filter(Boolean),
    ...s.where.streets.map((x) => x.name),
    ...s.where.systems,
    ...s.themeWords.map((w) => `${w} music`),
  ];
  const uniq = [...new Set(parts)];
  if (uniq.length) return andList(uniq.slice(0, 4)) + (uniq.length > 4 ? ` and ${fmt(uniq.length - 4)} more` : '');
  return ['region', 'street', 'event', 'musicblock'].includes(e.groupKey) ? 'Music' : '';
}

function soundPage(e, P, { info, d }) {
  const p = '../../../';
  const s = e.sound;
  const link = (key) => (info(key) ? `<a href="${P.href(key)}">${esc(info(key).name)}</a>` : esc(d.nameOf(key) || key));
  // One stand-in by name; a set of them (a music set the remake picks one of) as the players below.
  const standins = s.standins.length === 1 ? standinWords(s.standins[0], P, info) : 'one of these recordings';
  const found = s.known?.kind === 'found';
  const lost = found ? 'The original recording survives, but' : 'The original recording is still missing, so';
  const NOW = {
    snd_original: QUIET[s.key] || (s.remakeOnly ? 'New in Groddle, it plays one of Tiny Speck’s own recordings.' : 'The remake plays Tiny Speck’s own recording.'),
    snd_standin: s.remakeOnly ? `New in Groddle, it borrows ${standins}.` : `${lost} the remake plays ${standins} in its place.`,
    snd_synth: s.remakeOnly ? 'New in Groddle: a short tone the remake makes itself.' : `${lost} the remake plays a short tone it makes itself.`,
    snd_silent: s.known?.kind === 'none' ? 'Silent, as in the original: nothing in Tiny Speck’s game ever played this sound.' : s.dead ? 'Silent, as in the original: Tiny Speck’s final game no longer played this sound.' : 'Silent, as in the original: the street is meant to be quiet.',
    snd_missing: 'Nothing plays yet: the original recording is still missing, and the remake has no stand-in for it.',
  };
  // A recording left out on purpose (sounds.mjs WITHHELD) says why, with no stand-in to play and no ask for it.
  const now = s.withheld ? `<p class="cat-status-text">${esc(s.withheld.now)}</p>` : `<p class="cat-status-text">${NOW[e.status]}</p>${soundPlayers(e, p, info)}`;

  const orig = [];
  if (s.moment) orig.push(`<p class="cat-desc">${esc(stop(s.moment))}</p>`);
  if (s.themeWords.length) orig.push(`<p>Part of the ${andList(s.themeWords.map(esc))} music.</p>`);
  if (s.remakeOnly) orig.push('<p>The original game had no sound here. This one is new in Groddle, so nothing is missing.</p>');
  else if (s.original) {
    const from = s.original.from ? `, from ${esc(s.original.from)}${s.original.bestFit ? ', the closest match by name' : ''}` : '';
    orig.push(`<p>The original recording: ${s.original.name ? `<strong>${esc(s.original.name)}</strong>` : 'Tiny Speck’s own'}${from}.</p>`);
    if (s.original.shared) orig.push(`<p>It is the same recording as ${link(`sounds:${s.original.shared.toLowerCase()}`)}.</p>`);
    if (s.known) orig.push(`<p>${esc(s.known.say)}</p>`);
  } else if (s.withheld) orig.push(...s.withheld.about.map((t) => `<p>${esc(t)}</p>`));
  else if (found) orig.push(`<p>The original recording: <strong>${esc(s.known.file)}</strong>.</p><p>${esc(s.known.say)}</p>`);
  else if (s.known?.kind === 'none') orig.push(`<p>${esc(s.known.say)}</p>`);
  else if (s.dead) orig.push('<p>Tiny Speck’s code still names this sound, but the line that played it was switched off before the game closed.</p>');
  else if (e.status === 'snd_silent') orig.push('<p>Tiny Speck’s streets name it for a street that plays no music.</p>');
  else {
    orig.push(`<p>The original recording has not been found yet. ${s.lostName ? `Tiny Speck’s file was called <strong class="snd-miss-file">${esc(s.lostName)}</strong>.` : 'Its file name is not known.'}</p>${s.known ? `<p>${esc(s.known.say)}</p>` : ''}${askBox(p)}`);
  }
  orig.push(`<p class="cat-source">${SOUND_LICENCE}</p>`);

  // Where it plays.
  const plainTile = (name) => `<li><span class="ency-tile ency-tile-plain"><span class="ency-tile-pic">${P.img(null)}</span> <span class="ency-tile-name">${esc(name)}</span></span></li>`;
  const things = s.where.things.map((t) => (t.key && info(t.key) ? P.tile(t.key) : plainTile(t.key ? d.nameOf(t.key) || t.key : t.name)));
  const streetChip = (st) => P.chip(`${esc(st.name)}${st.place && info(st.place) ? `, ${esc(info(st.place).name)}` : ''}`, { link: st.place && info(st.place) ? `${P.href(st.place)}#${esc(st.anchor)}` : null, cls: 'ency-place' });
  const loops = s.where.streets.filter((x) => x.music).map(streetChip);
  const plays = s.where.streets.filter((x) => !x.music).map(streetChip);
  const regions = e.refs.filter((r) => r.rel === 'region-music').map((r) => P.chip(esc(info(r.to).name), { pic: info(r.to).icon, link: P.href(r.to), cls: 'ency-place' }));
  const region = s.region ? d.sounds.regions.find((r) => r.id === s.region.id) : null;
  const thingsLead = s.key === 'METALMAKER'
    ? `<p class="ency-lead-small">Only plays on the ${link('item:metalmaker')} while it works once you buy the ${link('imagination:metalmaking_music')} Imagination card (500 iMG, needs ${link('skills:metalwork_1')}) and leave its music on.</p>`
    : '';
  const where = [
    regions.length ? sub('Regions', `<p class="ency-lead-small">The remake plays ${region.tracks > 1 ? `the ${esc(region.label)} set` : 'it'} in ${regions.length === 1 ? 'this region' : `these ${fmt(regions.length)} regions`}${region.tracks > 1 ? ', one track after another' : ''}${region.others.length ? `; ${region.others.length === regions.length ? 'they are' : 'some are'} the regions with no set of their own` : ''}.</p>${P.chips(regions)}`) : '',
    loops.length ? sub('Streets it loops on', P.chips(loops)) : '',
    things.length ? sub('Things that play it', `${thingsLead}${P.tiles(things)}`) : '',
    plays.length ? sub('Streets it plays on', P.chips(plays)) : '',
    s.where.systems.length ? sub('In the game', P.chips(s.where.systems.map((w) => P.chip(esc(w))))) : '',
  ].filter(Boolean).join('\n        ');
  const whereBody = where || `<p class="cat-muted">${s.remakeOnly ? 'The remake plays it at the moment above.' : 'Tiny Speck’s game lists it, but nothing that survives says where it played.'}</p>`;
  return `${entryHead(e, P, { subline: `Sound key <span class="ency-key">${esc(s.key)}</span>` })}
  <main>
${band('now-h', 'What plays now', now)}
${band('orig-h', s.remakeOnly ? 'About this sound' : 'In Tiny Speck’s game', orig.join('\n        '), { alt: true })}
${band('where-h', 'Where it plays', whereBody)}
  </main>`;
}

/** The section's counts, from the entries: the sounds of the original by status, and those new in Groddle. */
export function soundCounts(list) {
  const orig = list.filter((e) => !e.sound.remakeOnly);
  const miss = orig.filter(stillMissing);
  const n = (l, st) => l.filter((e) => e.status === st).length;
  return {
    all: list.length, total: orig.length, original: n(orig, 'snd_original'), silent: n(orig, 'snd_silent'),
    still: miss.length, stillStandin: n(miss, 'snd_standin'), stillSynth: n(miss, 'snd_synth'), stillNothing: n(miss, 'snd_missing'),
    back: orig.filter((e) => (e.sound.original || e.sound.known?.kind === 'found') && e.status !== 'snd_original').length, remake: list.length - orig.length,
    byStatus: Object.fromEntries(SOUND_STATUSES.map((st) => [st, n(list, st)])),
  };
}
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const stillWords = (c) => `${plural(c.stillStandin, 'plays', 'play')} a stand-in recording for now, ${fmt(c.stillSynth)} a synth stand-in, and ${plural(c.stillNothing, 'plays', 'play')} nothing yet`;

function soundsIndex(sec, list, info, nameOf) {
  const p = '../../';
  const P = makeParts(p, info, nameOf);
  const c = soundCounts(list);
  const groups = SOUND_GROUPS.map((g) => ({ ...g, list: list.filter((e) => e.groupKey === g.key) })).filter((g) => g.list.length);
  const tile = (e) => P.tile(e.key, { sub: `<span class="cat-st st-${esc(e.status)}">${esc(statusLabel(e.status))}</span>` })
    .replace('<li>', `<li data-name="${esc(`${e.name} ${e.sound.key}`.toLowerCase())}" data-status="${esc(e.status)}">`);
  const groupHtml = groups.map((g) => {
    let inner;
    if (g.key === 'region') {
      const sets = [...new Set(g.list.map((e) => e.sound.region.id))];
      inner = sets.map((id) => {
        const tracks = g.list.filter((e) => e.sound.region.id === id).sort((a, b) => a.sound.region.n - b.sound.region.n);
        const places = tracks[0].refs.filter((r) => r.rel === 'region-music' && info(r.to)).map((r) => P.chip(esc(info(r.to).name), { link: P.href(r.to), cls: 'ency-place' }));
        const label = tracks[0].name.replace(/ track \d+$/, '');
        return `<div class="snd-sub"><h3>${esc(label)} <span class="count">${fmt(tracks.length)}</span></h3>${P.chips(places)}${P.tiles(tracks.map(tile), 'ency-grid')}</div>`;
      }).join('\n        ');
    } else inner = P.tiles(g.list.map(tile), 'ency-grid');
    return `<section class="ency-group" id="g-${esc(g.key)}" aria-label="${esc(g.label)}" data-group="${esc(g.label)}"><h2>${esc(g.label)} <span class="count">${fmt(g.list.length)}</span></h2><p class="snd-blurb">${esc(g.blurb)}</p>${inner}</section>`;
  }).join('\n      ');
  const chips = SOUND_STATUSES.map((st) => `<li><a class="chip" href="#st-${st}" data-st="${st}"><span class="dot st-${st}" aria-hidden="true"></span><span>${esc(statusLabel(st))}</span> <span class="count">${fmt(c.byStatus[st])}</span></a></li>`).join('');
  const byStatus = SOUND_STATUSES.filter((st) => c.byStatus[st]).map((st) => `<h3 id="st-${st}"><span class="dot st-${st}" aria-hidden="true"></span> ${esc(statusLabel(st))} <span class="count">${fmt(c.byStatus[st])}</span></h3>
        <p class="snd-blurb">${esc(SOUND_MEANS[st])}</p>
        <ul class="snd-names">${list.filter((e) => e.status === st).map((e) => `<li><a href="${e.id}/">${esc(e.name)}</a></li>`).join('')}</ul>`).join('\n        ');
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(sec.label)}</p>
      <h1>${esc(sec.label)}</h1>
      <p class="lead">Every tune and sound Tiny Speck’s game played, what the remake plays for it today, and where it plays. If you are here to help, the <a href="${STILL_MISSING}/">Still missing</a> list shows what we are still looking for.</p>
      <p class="cat-score"><strong>${fmt(c.original)}</strong> of ${fmt(c.total)} sounds and tunes from the original game play Tiny Speck’s own recording.</p>
      <p class="cat-note">${fmt(c.still)} are still missing their recording: ${stillWords(c)}. ${c.back ? `${c.back === 1 ? '1 has its recording back but plays' : `${fmt(c.back)} have their recordings back but play`} another for now. ` : ''}${plural(c.silent, 'is', 'are')} silent, as in the original. ${plural(c.remake, 'more is', 'more are')} new in Groddle.</p>
      <ul class="snd-status" role="group" aria-label="Status">${chips}</ul>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="cat-tools">
        <label class="history-search cat-search" for="q">
          <span class="visually-hidden">Filter music and sounds</span>
          <input id="q" type="search" placeholder="Filter by name or sound key" autocomplete="off" spellcheck="false" data-filter />
        </label>
        <div class="cat-selects">
          <label><span>Group</span>
            <select id="grp" data-group>
              <option value="">All groups</option>
${groups.map((g) => `              <option value="${esc(g.label)}">${esc(g.label)} (${fmt(g.list.length)})</option>`).join('\n')}
            </select>
          </label>
        </div>
      </div>
      <ul class="snd-jump" aria-label="Groups">${groups.map((g) => `<li><a href="#g-${esc(g.key)}">${esc(g.label)}</a></li>`).join(' ')}</ul>
      <p class="cat-count" id="count" aria-live="polite">${fmt(list.length)} sounds</p>
      ${groupHtml}
      <section class="snd-by-status" id="by-status" aria-labelledby="by-status-h">
        <h2 id="by-status-h">By status</h2>
        ${byStatus}
      </section>
      <p class="cat-source">${SOUND_LICENCE}</p>
    </div>
  </main>
`;
  return shell({ p, title: `${sec.label} · Groddle Encyclopedia`, description: `${sec.blurb} ${c.original} of ${c.total} play Tiny Speck’s own recording in the Groddle Afternoon remake.`, body, script: true });
}

function stillMissingPage(list, info, nameOf) {
  const p = '../../../';
  const P = makeParts(p, info, nameOf);
  const c = soundCounts(list);
  const miss = list.filter(stillMissing);
  const groups = SOUND_GROUPS.map((g) => ({ ...g, list: miss.filter((e) => e.groupKey === g.key) })).filter((g) => g.list.length);
  const row = (e) => `<li id="${esc(e.id)}"><span class="snd-miss-name"><a href="${P.href(e.key)}">${esc(e.name)}</a> <span class="ency-key">${esc(e.sound.key)}</span></span> <span class="snd-miss-file">${e.sound.lostName ? esc(e.sound.lostName) : 'file name not known'}</span> <span class="snd-miss-for">${esc(soundFor(e, info))}</span> <span class="cat-st st-${esc(e.status)}">${esc(statusLabel(e.status))}</span></li>`;
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Music and sounds</a> · Still missing</p>
      <h1>Still missing</h1>
      <p class="lead">${fmt(c.still)} sounds and tunes from the original game are still missing their recording: ${stillWords(c)}. If you kept any of them, from the game, its website or anywhere else, they would help.</p>
      ${askBox(p)}
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <p class="ency-lead-small">Each one with the name of Tiny Speck’s file, where it is known, what it was for, and what the remake plays for now.</p>
      ${groups.map((g) => `<section class="ency-group" id="g-${esc(g.key)}" aria-label="${esc(g.label)}"><h2>${esc(g.label)} <span class="count">${fmt(g.list.length)}</span></h2><ul class="snd-miss">${g.list.map(row).join('')}</ul></section>`).join('\n      ')}
      ${askBox(p)}
      <p class="cat-source">${SOUND_LICENCE}</p>
    </div>
  </main>
`;
  return shell({ p, title: 'Still missing · Music and sounds · Groddle Encyclopedia', description: `${c.still} sounds and tunes from Tiny Speck’s game whose recordings are still missing. Have one? Email ${EMAIL}.`, body, script: true });
}

/* -- Indexes -------------------------------------------------- */

const GROUP_WORD = { quests: 'Kind', animals: 'Kind', people: 'Kind', skills: 'Category', places: 'Kind', achievements: 'Category', sounds: 'Group', streets: 'Region', stores: 'Kind' };
/** The filter's "All …" option: the group word's plural (review B3: "All categorys"). */
const groupPlural = (word) => { const w = word.toLowerCase(); return /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`; };

/**
 * The quests list's status chips and its By status lists (anchors without JavaScript, as on Music and
 * sounds): the quests not in the remake, so players can browse the never finished ones on their own.
 */
const QUEST_STATUS_MEANS = {
  missing: 'Not in Groddle yet: the original had them, and they are on the list to bring back.',
  lost: 'Lost for now: they needed other players or Tiny Speck’s own servers in a way Groddle does not bring back yet.',
  unbuilt_original: 'Never finished by Tiny Speck: written, but never offered to players. Each page shows what survives, and you can ask for one on the Ideas board.',
  retired_original: 'Retired by Tiny Speck: players had these once, before the game changed. What replaced them is in Groddle.',
  staff_only: 'Only Tiny Speck’s staff were ever offered these.',
};

function questStatusParts(list) {
  const order = Object.keys(STATUS).filter((st) => list.some((e) => e.status === st));
  const n = (st) => list.filter((e) => e.status === st).length;
  const chips = `<ul class="snd-status" role="group" aria-label="Status">${order.map((st) => `<li><a class="chip" href="#st-${st}" data-st="${st}"><span class="dot st-${st}" aria-hidden="true"></span><span>${esc(statusLabel(st))}</span> <span class="count">${fmt(n(st))}</span></a></li>`).join('')}</ul>`;
  const lists = order.filter((st) => !inRemake(st)).map((st) => `<h3 id="st-${st}"><span class="dot st-${st}" aria-hidden="true"></span> ${esc(statusLabel(st))} <span class="count">${fmt(n(st))}</span></h3>
        <p class="snd-blurb">${esc(QUEST_STATUS_MEANS[st] || `${statusLabel(st)}.`)}</p>
        <ul class="snd-names">${list.filter((e) => e.status === st).map((e) => `<li><a href="${esc(e.id)}/">${esc(e.name)}</a></li>`).join('')}</ul>`);
  // The chips of statuses in the remake have no list of their own: their anchor is the whole list.
  const inAnchors = order.filter(inRemake).map((st) => `<span id="st-${st}"></span>`).join('');
  const section = `<section class="snd-by-status" id="by-status" aria-labelledby="by-status-h">${inAnchors}
        <h2 id="by-status-h">Not in the remake, by status</h2>
        ${lists.join('\n        ')}
      </section>`;
  return { chips, section };
}

/** A list card's status line: nothing for a plain In the remake, which was on nearly every card (I1633). */
const statusLine = (e) => `${e.cantEarn ? `<span class="cat-st st-missing">${esc(CANT_EARN_PILL)}</span>` : e.status === 'source' ? '' : `<span class="cat-st st-${esc(e.status)}">${esc(statusLabel(e.status))}</span>`}${neverReleased(e.key) ? ` ${neverReleasedTag()}` : ''}`.trim();

/**
 * I1639: a quest's row says what it is before you open it: the picture of what brings it (the skill, else the person,
 * the badge or the quest before it, else the first thing it asks for, else the book), how you get it and its iMG.
 */
function questRow(e, P, info, d) {
  const q = e.quest;
  const named = (key) => info(key) || null;
  let pic = null;
  const how = [];
  const say = (verb, key) => { const it = named(key); how.push(`${verb} ${it?.name || d.nameOf(key) || ''}`.trim()); pic ||= it?.icon || null; };
  const quest = (id) => { how.push(`After ${named(`quests:${id}`)?.name || d.nameOf(`quests:${id}`) || 'another quest'}`); };
  for (const t of q.offerTriggers) {
    if (t.type === 'skill') say('Learn', `skills:${t.skill}`);
    else if (t.type === 'npc') { const k = d.keyOf(t.npc) || d.stubKey(t.npc); if (k) say('From', k); }
    else if (t.type === 'quest') quest(t.quest);
    else if (t.type === 'achievement') say('Earn', `achievements:${t.achievement}`);
    else if (t.type === 'level') how.push(`Reach level ${fmt(t.level)}`);
    else if (t.type === 'region') how.push(`In ${t.region}`);
    else if (t.type === 'inferred' && t.quests?.length) quest(t.quests[0]);
    else if (t.type === 'inferred' && t.level) how.push(`Reach level ${fmt(t.level)}`);
  }
  const gave = REMAKE_QUESTS[e.id]?.gave || '';
  const giver = /\{(people:[a-z0-9_]+)\}/.exec(gave)?.[1];
  if (!how.length && giver) say('From', giver);
  if (!how.length && q.prereqQuests.length) quest(q.prereqQuests[0]);
  pic ||= e.refs.filter((r) => !r.to.startsWith('quests:')).map((r) => named(r.to)?.icon).find(Boolean) || e.icon;
  const img = q.rewards?.xp ? `${fmt(q.rewards.xp)} iMG` : '';
  const line = [inRemake(e.status) ? how[0] || 'Comes as you play' : '', img].filter(Boolean).map(esc).join(' · ');
  const st = statusLine(e);
  return `<li><a class="ency-tile ency-quest${inRemake(e.status) ? '' : ' ency-tile-out'}" href="${P.href(e.key)}"><span class="ency-tile-pic">${P.img(pic, 'ency-quest-ic', 54)}</span> <span class="ency-quest-text"><span class="ency-tile-name">${esc(e.name)}${sep()}</span> <span class="ency-tile-sub">${[line, st].filter(Boolean).join(' ')}</span></span></a></li>`;
}

/** I1635: a region's card, its painting across the top and how many streets it has. */
const placeTile = (e, P) => `<li><a class="ency-tile ency-place-card${inRemake(e.status) ? '' : ' ency-tile-out'}" href="${P.href(e.key)}"><span class="ency-tile-pic">${P.img(e.icon, 'ency-place-pic', 280).replace(/sizes="[^"]*"/, 'sizes="(max-width: 520px) 46vw, 290px"')}</span> <span class="ency-tile-name">${esc(e.name)}${sep()}</span> <span class="ency-tile-sub">${[`${fmt(e.streets.length)} ${e.streets.length === 1 ? 'street' : 'streets'}`, statusLine(e)].filter(Boolean).join(' ')}</span></a></li>`;

/**
 * #1172: a section's Status filter beside its Kind (sec.statusFilter): All, In Groddle and Not in Groddle with
 * their counts, the items catalog's words, each option wearing its pill's colour (combobox.js data-dot). Like Kind
 * it is a plain <select> without JavaScript, and encyclopedia.js filters the tiles by their data-here with it.
 */
const hereOf = (e) => (inRemake(e.status) ? 'yes' : 'no');
const statusSelect = (list, inCount) => `          <label><span>Status</span>
            <select id="here" data-here>
              <option value="">All (${fmt(list.length)})</option>
              <option value="yes" data-dot="source">In Groddle (${fmt(inCount)})</option>
              <option value="no" data-dot="missing">Not in Groddle (${fmt(list.length - inCount)})</option>
            </select>
          </label>
`;

function sectionIndex(sec, list, info, d) {
  const { nameOf } = d;
  const p = '../../';
  const P = makeParts(p, info, nameOf);
  const groups = [...new Set(list.map((e) => e.group))];
  const inCount = list.filter((e) => inRemake(e.status)).length;
  const byStatus = sec.key === 'quests' ? questStatusParts(list) : null;
  const here = Boolean(sec.statusFilter);
  const groupHtml = groups.map((g) => {
    // A section's tilePic draws its cards with another picture than the entry's icon (the Giants' portraits).
    const draw = sec.key === 'quests' ? (e) => questRow(e, P, info, d) : sec.key === 'places' ? (e) => placeTile(e, P) : (e) => P.tile(e.key, { sub: statusLine(e), ...(sec.tilePic?.(e) || {}) });
    const rows = list.filter((e) => e.group === g).map((e) => draw(e).replace('<li>', `<li data-name="${esc(e.name.toLowerCase())}"${byStatus ? ` data-status="${esc(e.status)}"` : ''}${here ? ` data-here="${hereOf(e)}"` : ''}>`));
    return `<section class="ency-group" aria-label="${esc(g)}" data-group="${esc(g)}"><h2>${esc(g)} <span class="count">${fmt(rows.length)}</span></h2>${P.tiles(rows, sec.key === 'quests' ? 'ency-grid ency-quests' : sec.key === 'places' ? 'ency-grid ency-places' : 'ency-grid')}</section>`;
  }).join('\n      ');
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(sec.label)}</p>
      <h1>${esc(sec.label)}</h1>
      <p class="lead">${esc(sec.blurb)}</p>
      <p class="cat-score"><strong>${fmt(inCount)}</strong> of ${fmt(list.length)}${sec.noun ? ` ${esc(sec.noun)}` : ''} are in the remake.${sec.scoreMore ? ` ${sec.scoreMore(list)}` : ''}</p>
${byStatus ? `      ${byStatus.chips}\n` : ''}${sec.key === 'recipes' ? '      <p class="cat-score ency-more">Looking for one thing? <a href="all/">Every recipe, A to Z by what it makes</a> · <a href="planner/">What do I need? The recipe planner</a> · <a href="../foods/">Foods by energy</a></p>\n' : ''}    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="cat-tools">
        <label class="history-search cat-search" for="q">
          <span class="visually-hidden">Filter ${esc(sec.noun || sec.label.toLowerCase())}</span>
          <input id="q" type="search" placeholder="Filter by name" autocomplete="off" spellcheck="false" data-filter />
        </label>
${groups.length > 1 ? `        <div class="cat-selects">
          <label><span>${esc(GROUP_WORD[sec.key] || sec.groupWord)}</span>
            <select id="grp" data-group>
              <option value="">All ${esc(groupPlural(GROUP_WORD[sec.key] || sec.groupWord))}</option>
${groups.map((g) => { const pic = list.find((e) => e.group === g && e.icon)?.icon; return `              <option value="${esc(g)}"${pic ? ` data-icon="${p}${esc(pic.src)}"${pic.crop ? ` data-crop="${esc(cropVars(pic))}"` : ''}` : ''}>${esc(g)} (${fmt(list.filter((e) => e.group === g).length)})</option>`; }).join('\n')}
            </select>
          </label>
${here ? statusSelect(list, inCount) : ''}        </div>\n` : ''}
      </div>
      <p class="cat-count" id="count" aria-live="polite">${fmt(list.length)} ${esc(sec.noun || sec.label.toLowerCase())}</p>
      ${groupHtml}${byStatus ? `\n      ${byStatus.section}` : ''}
    </div>
  </main>
`;
  return shell({ p, title: `${sec.label} · Groddle Encyclopedia`, description: `${sec.blurb} ${inCount} of ${list.length}${sec.noun ? ` ${sec.noun}` : ''} are in the Groddle Afternoon remake.`, body, script: true, css: sec.css });
}

function homePage(bySection, items, info, nameOf, stations = 0, regions = 0, furniture = { count: 0, icon: null }, foods = { count: 0, icon: null }) {
  const p = '../';
  const P = makeParts(p, info, nameOf);
  const itemsIn = [...items.values()].filter((i) => inRemake(i.status)).length;
  const sample = { quests: 'quests:animalkinship_nibble_meat', animals: 'animals:npc_piggy', people: 'people:street_spirit', skills: 'skills:animalkinship_1', places: 'places:groddle-meadow', achievements: 'achievements:bacon_biter', sounds: 'sounds:musicblock_d_green_01', streets: 'streets:hechey-track', stores: 'stores:produce' };
  const blurbOf = (s) => {
    if (s.key !== 'sounds') return s.blurb;
    const c = soundCounts(bySection.sounds);
    return `${s.blurb} ${fmt(c.original)} of ${fmt(c.total)} play Tiny Speck’s own recording.`;
  };
  // I1634: the eight sections people come for are large cards with their own line; the others are small ones under them.
  const MAIN = ['items/', 'quests/', 'skills/', 'animals/', 'people/', 'places/', 'recipes/', 'furniture/'];
  const card = (href, label, n, blurb, pic) => `<li><a class="ency-card${MAIN.includes(href) ? ' ency-card-main' : ''}" href="${href}">${P.img(pic, 'ency-card-ic', 64)}<span class="ency-card-text"><span class="ency-card-name">${esc(label)} <span class="count">${typeof n === 'string' ? esc(n) : fmt(n)}</span>${sep('.')}</span> <span class="ency-card-blurb">${esc(blurb)}</span></span></a></li>`;
  const cards = [
    card('items/', 'Items', items.size, `Every item, how to get it and what it is for. ${fmt(itemsIn)} are in the remake.`, info('item:apple')?.icon),
    // I431: every piece of furniture and its styles (furniture.mjs).
    card('furniture/', FURNITURE_TEXT.label, furniture.count, FURNITURE_TEXT.blurb, furniture.icon),
    // I607: foods ordered by energy (foods.mjs).
    card('foods/', FOODS_TEXT.label, foods.count, FOODS_TEXT.blurb, foods.icon),
    // The Wardrobe and Vanity (wardrobe.mjs) sits with the things, after Furniture.
    ...[...SECTIONS].sort((a, b) => (b.key === 'wardrobe') - (a.key === 'wardrobe')).map((s) => card(`${s.key}/`, s.label, s.cardCount ? s.cardCount(bySection[s.key]) : bySection[s.key].length, blurbOf(s), info(sample[s.key] || s.sample)?.icon || bySection[s.key][0]?.icon)),
  ];
  const hrefOf = (c) => /href="([^"]+)"/.exec(c)[1];
  const main = MAIN.map((h) => cards.find((c) => hrefOf(c) === h));
  const rest = cards.filter((c) => !MAIN.includes(hrefOf(c)));
  const tries = ['rasher', 'piggy', 'alchemy', 'Groddle Meadow'].map((q) => `<a href="?q=${encodeURIComponent(q)}">${q}</a>`).join(' ');
  const body = `
  <header class="masthead note-head cat-head ency-home-head">
    <div class="wrap">
      <h1>Groddle Encyclopedia</h1>
      <p class="lead">Every quest, item, creature and place: how to get it, what it needs and where to go.</p>
      <label class="history-search cat-search ency-search" for="q">
        <span class="visually-hidden">Search the encyclopedia</span>
        <input id="q" type="search" placeholder="What are you looking for?" autocomplete="off" spellcheck="false" data-search="search.json" />
      </label>
      <p class="ency-tries">Try ${tries}</p>
      <div class="chips ency-filter" role="group" aria-label="Section" id="sections" hidden></div>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <p class="cat-count" id="count" aria-live="polite"></p>
      <div id="results"></div>
      <section class="ency-cats" id="categories" aria-label="Sections">
        <ul class="ency-cards ency-cards-main" id="cards">
          ${main.join('\n          ')}
        </ul>
        <ul class="ency-cards ency-cards-more">
          ${rest.join('\n          ')}
        </ul>
      </section>
      ${howStrip((key) => P.img(info(key)?.icon, 'how-tile-ic', 56))}
      <div class="ency-more-ways">
        <p class="ency-lead-small ency-subway-link ency-map-link">Where is it? <a href="map/">The world map</a> shows Tiny Speck’s painted chart of Ur and all ${fmt(regions)} regions the remake has, with every street on its region’s map.</p>
        <p class="ency-lead-small ency-subway-link">Looking for a street? <a href="streets/with/">Streets with…</a> lists every street with a community garden, a shrine, each kind of vendor, a subway station, or each rock, tree and animal.</p>
        <p class="ency-lead-small ency-subway-link">Riding the subway? <a href="subway/">The subway map</a> shows its ${fmt(stations)} stations, both lines and the street each one comes up on.</p>
        <p class="ency-lead-small ency-subway-link">Building a Tower? <a href="how/tower-costs/#calculator">The Tower cost calculator</a> adds up materials, tool work and energy for any floor range, with one-click planner links.</p>
        <p class="ency-lead-small ency-subway-link">Matching your energy tank? <a href="foods/">Foods by energy</a> ranks all ${fmt(foods.count)} foods and energy drinks from highest energy to lowest.</p>
        <p class="ency-lead-small ency-subway-link">Everything here comes from Tiny Speck’s own game code, with what the remake has today.</p>
      </div>
    </div>
  </main>
`;
  return shell({ p, title: 'Groddle Encyclopedia', description: 'Quests, animals, people, skills, places, achievements, music and sounds, Imagination upgrades, recipes, buffs, feats and street projects, Giants and items from Tiny Speck’s game, with how to get each one and its status in the Groddle Afternoon remake.', body, script: true });
}

/* -- Write / check ------------------------------------------ */

const STATIC = new Set(['encyclopedia.js', 'search-core.js', 'search-results.js', 'elsewhere.js', 'search-spell.js', 'street-live.js', 'auctions-now.js', 'sections.css', 'streets.css', 'map.js', 'map.css', 'planner.js', 'planner-core.js', 'planner.css', 'costs.css', 'race.css', 'tower-calc.js', 'foods.js', 'foods.css']);
/** The Items section's folder: tools/catalog/build.mjs writes and checks it, so it is never a stray here. */
const CATALOG = `${OUT}/items`;

function strays(files) {
  const out = [];
  const dir = join(PUB, OUT);
  if (!existsSync(dir)) return out;
  const walk = (rel) => {
    for (const d of readdirSync(join(PUB, rel), { withFileTypes: true })) {
      const path = `${rel}/${d.name}`;
      if (path === CATALOG) continue;
      if (d.isDirectory()) {
        if (!Object.keys(files).some((f) => f.startsWith(`${path}/`))) out.push(`${path}/`);
        else walk(path);
      } else if (!files[path] && !(rel === OUT && STATIC.has(d.name))) out.push(path);
    }
  };
  walk(OUT);
  return out;
}

export function staleFiles(files) {
  const stale = Object.entries(files)
    .filter(([path, text]) => !existsSync(join(PUB, path)) || readFileSync(join(PUB, path), 'utf8') !== text)
    .map(([path]) => path);
  return [...stale, ...strays(files)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const { files, counts, leftOut } = await buildEncyclopedia();
  console.log(`Blank stubs left out: ${Object.entries(leftOut).map(([k, l]) => `${l.length} ${k}`).join(', ')}`);
  if (process.argv.includes('--check')) {
    const stale = staleFiles(files);
    if (stale.length) {
      console.error(`Encyclopedia is stale (${stale.length} files, e.g. ${stale.slice(0, 5).join(', ')}): run node tools/encyclopedia/build.mjs`);
      process.exit(1);
    }
    console.log(`Encyclopedia is current (${Object.keys(files).length} files, ${Math.round(performance.now() - t0)} ms)`);
  } else {
    for (const path of strays(files)) rmSync(join(PUB, path), { recursive: true });
    let wrote = 0;
    for (const [path, text] of Object.entries(files)) {
      const abs = join(PUB, path);
      if (existsSync(abs) && readFileSync(abs, 'utf8') === text) continue;
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, text);
      wrote += 1;
    }
    console.log(`${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')}; ${wrote} files written -> ${relative(root, join(PUB, OUT))}/ (${Math.round(performance.now() - t0)} ms)`);
  }
}
