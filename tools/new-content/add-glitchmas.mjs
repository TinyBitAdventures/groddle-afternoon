#!/usr/bin/env node
/**
 * Adds the Light the Glitchmas Tree section to the Groddle Originals page in Minn (/originals/,
 * made once by tools/new-content/to-minn.mjs and edited in Minn Admin since), in the shape of its
 * Pot Luck Day section: the event card with its status and dates, why a new project and how big it
 * is, the tree on Groddle Forest Junction, the three phases, the badge, the keepsake, the helpers'
 * ornaments, what lasts and the new art. The newest event goes first: the section stands before
 * Pot Luck Day (after the rules), and its link joins the page's jump links before Pot Luck Day's.
 * Nothing else on the page changes: every word already there is kept as it is, and a page that has
 * the section already is left alone.
 *
 * Facts come from the game: js/glitchmas-tree.js (TREE_CLASSES, BULBS, SWAG_BULBS, PHASE_DELAY_S,
 * TREE_TEXT, TREE_BADGES, LIGHTERS, ADMIRE_MOOD), js/glitchmas-keepsake.js (KEEPSAKE_TEXT,
 * STRING_TEXT, STRING_SPOTS), features/glitchmas-tree-feature.js, the server's glitchmas_tree.go,
 * and the plan research/plans/glitchmas-tree-2026-12-05.md (Austin's picks). Glitch's events in
 * the size table are Pot Luck Day's (to-minn.mjs).
 *
 * Its cards wear their icons through nc-icon-<name> rules in the site's style.css (GLITCHMAS_ICONS).
 * Those rules reach a site only with a site release, so each card also carries an icon the
 * stylesheet already has (its fallback, earlier in style.css), which the new rule overrides.
 *
 *   MINN_USER=admin MINN_PASS=... node tools/new-content/add-glitchmas.mjs [--site=https://groddle.localhost] [--dry]
 *   node tools/new-content/add-glitchmas.mjs --in=<content.html>    print the page with the section (exit 3: already there), for WP-CLI over SSH
 *
 * --site is the Minn site to write to (default the local one); --dry prints the section's blocks.
 */
import { readFileSync } from 'node:fs';

import { block, Minn } from '../changelog/to-minn.mjs';
import { p, h, group } from '../restoration/to-minn.mjs';
import { ADMIRE_MOOD, BULBS, LIGHTERS, PHASE_DELAY_S, REFERENCE_PLAYERS, SWAG_BULBS, TREE_BADGE, TREE_BADGES, TREE_CLASSES } from '../../public/js/glitchmas-tree.js?v=f4fd0050';
import { STRING_SPOTS } from '../../public/js/glitchmas-keepsake.js?v=a141706a';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const SITE = String(args.site || 'https://groddle.localhost').replace(/\/$/, '');

/** The section's anchor and title, and its dates as players read them. */
export const GLITCHMAS = Object.freeze({ id: 'glitchmas-tree', title: 'Light the Glitchmas Tree', status: 'Live', dates: 'Dec 12, 2026 to Jan 3, 2027' });

/**
 * Each card's icon (its nc-icon-<name> rule in the site's style.css, added with this section) and the
 * icon the stylesheet already had that it shows until that rule is on the site.
 */
export const GLITCHMAS_ICONS = Object.freeze({
  xmas_star_topper_lit: Object.freeze({ url: '/assets/sprites/made/glitchmas/xmas_star_topper_lit@3x.webp', fallback: 'bag_gift_box_wrapped' }),
  k03_tree02_snow_02: Object.freeze({ url: '/assets/decos/groddle/k03_tree02_snow_02.webp', fallback: 'street_spirit_groddle' }),
  gx_tree_lighter: Object.freeze({ url: '/assets/badges/gx_tree_lighter.webp', fallback: 'bag_gift_box_wrapped' }),
  glitchmas_tree_icon: Object.freeze({ url: '/assets/sprites/made/glitchmas/glitchmas_tree_icon@3x.webp', fallback: 'bag_gift_box_wrapped' }),
  xmas_ornament_gold: Object.freeze({ url: '/assets/sprites/made/glitchmas/xmas_ornament_gold@3x.webp', fallback: 'gem_moonstone' }),
});

const li = (words) => block('list-item', null, `<li>${words}</li>`);
const list = (items, { ordered = false, cls = '' } = {}) => {
  const tag = ordered ? 'ol' : 'ul';
  const attrs = { ...(ordered ? { ordered: true } : {}), ...(cls ? { className: cls } : {}) };
  return block('list', Object.keys(attrs).length ? attrs : null, `<${tag} class="wp-block-list${cls ? ` ${cls}` : ''}">${items.map(li).join('\n')}</${tag}>`);
};
/** A core table in the Notes table look, as to-minn.mjs draws Pot Luck Day's. */
const table = (head, rows, { cls = '', numCols = [] } = {}) => {
  const cell = (tag, i, words) => (numCols.includes(i) ? `<${tag} class="has-text-align-right" data-align="right">${words}</${tag}>` : `<${tag}>${words}</${tag}>`);
  const className = `note-table-wrap${cls ? ` ${cls}` : ''}`;
  return block('table', { hasFixedLayout: false, className }, `<figure class="wp-block-table ${className}"><table><thead><tr>${head.map((c, i) => cell('th', i, c)).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c, i) => cell('td', i, c)).join('')}</tr>`).join('')}</tbody></table></figure>`);
};
const chip = (words, tone = '') => `<span class="nc-chip${tone ? ` nc-chip-${tone}` : ''}">${words}</span>`;
/** A card with its icon and, before it, the icon the stylesheet already has (the later rule wins). */
const card = (cls, icon, tone, inner) => {
  const known = GLITCHMAS_ICONS[icon];
  if (!known) throw new Error(`no icon ${icon}`);
  return group('div', `${cls} nc-icon-${known.fallback} nc-icon-${icon} nc-tone-${tone}`, null, inner);
};

const [p1, p2, p3] = Object.values(TREE_CLASSES);
const need = (cls, id) => cls.requirements.find((r) => r.id === id).num;
const hours = PHASE_DELAY_S / 3600;
const badge = TREE_BADGES[TREE_BADGE];

/** The section's blocks. */
export function glitchmasSection() {
  const g = GLITCHMAS;
  return group('section', 'band nc-band', g.id, [group('div', 'wrap', null, [
    card('nc-event', 'xmas_star_topper_lit', 'accent', [
      p('nc-chips', `${chip(g.status, 'status')} ${chip(g.dates, 'date')}`),
      h(2, g.title, { id: `${g.id}-h`, cls: 'nc-event-title' }),
      p('nc-event-line', 'A town Glitchmas Tree on Groddle Forest Junction that everyone in Ur raises, trims and lights together. It opens with Glitchmas at midnight Pacific (08:00 UTC) on December 12 and stands until the end of January 3, when it is packed away until next Glitchmas.'),
    ]),

    group('div', 'nc-split', null, [
      group('div', 'nc-part', null, [
        h(3, 'Why a new project'),
        p('', 'Glitch never had a town tree, a tree lighting or a Glitchmas community goal. Its one Glitchmas tree was the snowy pine in Tiny Speck’s Winter Wingding party space, a private party spot sold with “trees for decorating”, and players decorated their own streets by hand. The Glitchmas Tree brings that pine out into the world for everyone, as one of Glitch’s street projects. It counts in 11s, as Glitch did, and its window ends on January 3, as Glitch’s own Glitchmas did.'),
      ]),
      group('div', 'nc-part', null, [
        h(3, 'How big it is'),
        p('', 'Glitch’s seasonal events were built from items and verbs, almost never quests. Instead of a quest, the Glitchmas Tree is one project built from Glitch’s own items and tools:'),
        table(['Event', 'New items', 'Quests', 'Badges'], [
          ['Zilloween (Glitch’s largest)', '18, plus 5 recipes', '0', '12'],
          ['Glitchmas 2011', '6', '0', '1'],
          ['Egg Hunt', '6', '0', '1'],
          ['Pi Day', '1', '0', '0'],
          ['Pot Luck Day', '5', '1', '5'],
          [`<strong>${g.title}</strong>`, '<strong>2</strong>', '<strong>0</strong>', '<strong>1</strong>'],
        ], { cls: 'nc-size', numCols: [1, 2, 3] }),
      ]),
    ]),

    card('nc-feature', 'k03_tree02_snow_02', 'moss', [
      h(3, 'The tree on Groddle Forest Junction', { cls: 'nc-feature-title' }),
      p('nc-feature-line', `Tiny Speck’s big snowy pine from the Winter Wingding, at the size Tiny Speck drew it there, grows on the street as the project does, for everyone there to see: an empty site with its sign and the project’s board, then the bare pine in its tub, then ornaments and tinsel, then a bulb for every Bulb given. When the ${BULBS}th Bulb is given the star lights, fireworks go off over the street and Global says so. From then until January 3 its bulbs glow from dusk to dawn every night, and Admire on the lit tree gives ${ADMIRE_MOOD} mood once a game day.`),
    ]),

    group('div', 'nc-part', null, [
      h(3, 'Three phases'),
      p('nc-part-lead', `The tree is built the way Glitch’s street projects were: bring items and tool work to its board, and everyone’s share of the rewards and the top helpers are worked out as for every project. Each phase opens a Groddle day (${hours} hours) after the one before, so each step has its moment. The amounts are set once, when the tree opens, for how many people have been playing: from half to twice the amounts for ${REFERENCE_PLAYERS} players. The ${BULBS} Bulbs never change. Playing alone, you raise a tree of your own at about a fifth of the amounts, with the same ${BULBS} Bulbs.`),
      list([
        `${p1.title}: Planks, Ice and String, then dig the hole with a Shovel and heave the pine up with a Hatchet. The big pine stands in its tub.`,
        `${p2.title}: Chunks of Sparkly for glitter, Paper for paper chains, Thread for tinsel and currants for the ornament fund, then hang the ornaments with a Tinkertool. Ornaments and tinsel go up.`,
        `${p3.title}: ${need(p3, 'gx305')} Bulbs, Copper Ingots for the wire and a Tinkertool to string them. Every Bulb given lights one of the ${BULBS} bulbs strung along the tree’s ${SWAG_BULBS.length} swags, and the ${BULBS}th lights the star.`,
      ], { ordered: true, cls: 'nc-steps' }),
    ]),

    group('div', 'nc-part', null, [
      h(3, 'Badge'),
      p('nc-part-lead', 'One badge, its picture drawn in the style of Tiny Speck’s own badges. Glitch’s one Glitchmas badge was Pop Idol, for pulling crackers.'),
      group('div', 'nc-badges', null, [card('nc-badge', 'gx_tree_lighter', 'sun', [
        p('nc-medal', ''),
        h(4, badge.name, { cls: 'nc-badge-name' }),
        p('nc-badge-line', 'Helping with a Glitchmas Tree that gets lit, counted each Glitchmas'),
      ])]),
    ]),

    card('nc-feature', 'glitchmas_tree_icon', 'plum', [
      h(3, 'The felt Glitchmas Tree', { cls: 'nc-feature-title' }),
      p('nc-feature-line', `Every helper gets a little felt Glitchmas Tree for their home by post, once each Glitchmas, even if the town tree is packed away before it is lit. It is Tiny Speck’s own felt tree with a stitched star, drawn in 2009 and never shipped in Glitch. Set it up at home in Decorate and choose Light up: its stitched garlands glow in three colours and its star shines. Helpers of a tree that got lit also get a String of Lights, which hangs ${STRING_SPOTS.length} little bulbs along its garlands.`),
    ]),

    card('nc-feature', 'xmas_ornament_gold', 'sky', [
      h(3, 'The helpers’ ornaments', { cls: 'nc-feature-title' }),
      p('nc-feature-line', `The top ${LIGHTERS} helpers, by what they put in over all three phases, each hang a bigger ornament on the trimmed tree: gold for the top helper, then icy blue, striped and Piggy in turn. Every helper also hangs one ornament of their own in one of those four, in place of one of Tiny Speck’s red ornaments, and it shows their name when you point at it. The tree’s Look names the top helpers and counts everyone who helped.`),
    ]),

    group('div', 'nc-part', null, [
      h(3, 'What lasts'),
      group('div', 'nc-lasts', null, [
        group('div', 'nc-last nc-tone-moss', null, [
          h(4, 'Stays', { cls: 'nc-last-title' }),
          list(['The Tree Lighter badge.', 'The felt Glitchmas Tree and its String of Lights.']),
        ]),
        group('div', 'nc-last nc-tone-sun', null, [
          h(4, 'Ends on its own', { cls: 'nc-last-title' }),
          p('', 'After January 3 the town tree, its board and its site are packed away for everyone. A fresh tree is raised each Glitchmas.'),
        ]),
      ]),
    ]),

    group('div', 'nc-callout', null, [
      h(3, 'New art, made for Groddle'),
      p('', 'The star, the bulbs, the tinsel, the stand, the empty site, the four ornaments, the badge’s picture and the String of Lights’ icon were drawn new for Groddle, in the style of Tiny Speck’s Glitchmas art. The felt tree, its star and the red ornament are Tiny Speck’s own drawings, never shipped in Glitch. All of it is on the <a href="/restoration/#made">Made for Groddle</a> section of the Restoration report.'),
    ]),
  ])]);
}

/** The section's link in the page's jump links. */
const JUMP = `<a href="#${GLITCHMAS.id}">${GLITCHMAS.title}</a>`;

/**
 * The page's content with the section added before Pot Luck Day (else before the first nc-band
 * section) and its jump link before Pot Luck Day's (else after the rules'); null when the section
 * is already there. Throws when the page has neither place.
 */
export function withGlitchmas(content) {
  if (/"anchor":"glitchmas-tree"|\bid="glitchmas-tree"/.test(content)) return null;
  const opener = (re) => content.search(re);
  let at = opener(/<!-- wp:group \{[^}]*"anchor":"pot-luck-day"/);
  if (at < 0) at = opener(/<!-- wp:group \{"tagName":"section"[^}]*"className":"[^"]*\bnc-band\b/);
  if (at < 0) throw new Error('no Pot Luck Day section or other original on the page to stand before');
  let out = `${content.slice(0, at)}${glitchmasSection()}\n\n${content.slice(at)}`;
  const pld = '<a href="#pot-luck-day">';
  if (out.includes(pld)) out = out.replace(pld, `${JUMP} ${pld}`);
  else if (/<a href="#how">[^<]*<\/a>/.test(out)) out = out.replace(/(<a href="#how">[^<]*<\/a>)/, `$1 ${JUMP}`);
  else throw new Error('no jump links on the page');
  return out;
}

async function main() {
  if (args.dry) {
    console.log(glitchmasSection());
    return;
  }
  if (args.in) {
    const added = withGlitchmas(readFileSync(String(args.in), 'utf8'));
    if (added === null) {
      console.error('the page already has the Light the Glitchmas Tree section; left alone');
      process.exit(3);
    }
    process.stdout.write(added);
    return;
  }
  const minn = new Minn(SITE);
  await minn.signIn(process.env.MINN_USER || 'admin', process.env.MINN_PASS || '');
  const found = await minn.rest('GET', '/wp/v2/pages?slug=originals&status=publish,draft,private,pending&context=edit');
  if (!found[0]) throw new Error(`no Groddle Originals page (slug originals) on ${SITE}`);
  const added = withGlitchmas(found[0].content.raw);
  if (added === null) {
    console.log(`page ${found[0].id} already has the Light the Glitchmas Tree section; left alone`);
    return;
  }
  const saved = await minn.rest('POST', `/wp/v2/pages/${found[0].id}`, { content: added });
  console.log(`added the Light the Glitchmas Tree section to page ${saved.id} at ${saved.link}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
