#!/usr/bin/env node
/**
 * Puts the Snaps page (/snaps/, the site's src/SnapsPage.php) in the header menu (idea I471): in the
 * Multiplayer submenu, a Snaps link after Players. Nothing else changes.
 *
 * It keeps every other byte of the menu, and it is idempotent: a menu that already has the link there is
 * left alone. Any other shape (no Multiplayer submenu, no Players in it, a snaps link somewhere else) is
 * refused and nothing is written. Run it once the site with the page is live.
 *
 *   node tools/site-nav/add-snaps-link.mjs --menu=<file>                   print the changed markup
 *   node tools/site-nav/add-snaps-link.mjs --site=<webroot> [--write]      the local site, through WP-CLI
 *   node tools/site-nav/add-snaps-link.mjs --live [--write]                groddleafternoon.com over SSH
 *
 * --site and --live read the newest published wp_navigation post (as SiteNav::links does) and only show
 * the change unless --write is given; after writing they read the post back and check it.
 */
import { readFileSync } from 'node:fs';

import { blocks, runner } from './add-gaps-link.mjs';

export const SNAPS = { label: 'Snaps', url: '/snaps/' };

const LINK = 'core/navigation-link';
const SUBMENU = 'core/navigation-submenu';
const isLink = (node, label, url) => node.name === LINK && node.attrs.label === label && node.attrs.url === url;
const line = () => `<!-- wp:navigation-link ${JSON.stringify({ label: SNAPS.label, url: SNAPS.url, kind: 'custom' })} /-->`;

/**
 * The menu with the change made: { markup, changed, note }. Throws (writing nothing) when the menu is
 * not the shape the change expects.
 */
export function addSnapsLink(markup) {
  markup = String(markup);
  const all = blocks(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const links = walk(all).filter((n) => (n.name === LINK || n.name === SUBMENU) && String(n.attrs.url || '').replace(/\/?$/, '/') === SNAPS.url);
  const menus = all.filter((n) => n.name === SUBMENU && n.attrs.label === 'Multiplayer');
  if (menus.length !== 1) throw new Error(`expected one top-level Multiplayer submenu, found ${menus.length}`);
  const inner = menus[0].inner;
  if (links.length === 1 && inner.some((n) => isLink(n, SNAPS.label, SNAPS.url))) return { markup, changed: false, note: 'the menu already has Snaps under Multiplayer' };
  if (links.length) throw new Error('the menu already links to /snaps/ somewhere else: change it in Minn Admin');
  const players = inner.find((n) => isLink(n, 'Players', '/players/'));
  if (!players) throw new Error('the Multiplayer submenu has no Players link');
  return {
    markup: markup.slice(0, players.end) + '\n\n' + line() + markup.slice(players.end),
    changed: true, note: 'added Snaps after Players under Multiplayer',
  };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (args.menu) {
    const out = addSnapsLink(readFileSync(args.menu, 'utf8'));
    console.error(out.note);
    process.stdout.write(out.markup);
    return;
  }
  if (!args.site && !args.live) {
    console.error('usage: add-snaps-link.mjs (--menu=<file> | --site=<webroot> | --live) [--write]');
    process.exit(2);
  }
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  // WP-CLI prints the field with a newline after it, which is not part of the post.
  const before = wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = addSnapsLink(before);
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed) return;
  if (!args.write) {
    console.log('\n--- after (not written; add --write) ---\n' + out.markup);
    return;
  }
  wp(['post', 'update', id, '-'], out.markup);
  const after = wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  if (after !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (err) {
    console.error(`add-snaps-link: ${err.message}`);
    process.exit(1);
  }
}
