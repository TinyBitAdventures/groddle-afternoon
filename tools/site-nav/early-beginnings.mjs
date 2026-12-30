#!/usr/bin/env node
/**
 * The site's own content for the move from the Notes to Early beginnings (Austin 2026-12-30: "replace the /changelog/
 * section and posted items with the new /early-beginnings/ page"). The menu's Notes link becomes Early beginnings, the
 * three pages that name the Notes name what took their place, and the 21 posts and the Notes page become drafts:
 * nothing is deleted, so a note can be read again in Minn Admin. The addresses redirect by themselves (the site's
 * src/BeginningsPage.php). Safe to run twice.
 *
 *   node tools/site-nav/early-beginnings.mjs --site=<webroot> [--write]   the local site, through WP-CLI
 *   node tools/site-nav/early-beginnings.mjs --live [--write]             groddleafternoon.com over SSH
 *
 * On live once the site release with the page is up, and before the game's deploy, which writes the menu into the
 * built pages. Without --write it only says what it would do.
 */
import { readFileSync } from 'node:fs';
import { blocks, runner } from './add-gaps-link.mjs';

export const OLD = '/changelog/';
export const NEW = '/early-beginnings/';

/** The menu with its Notes link renamed and pointed at the page, every other byte kept. */
export function renameNotes(markup) {
  markup = String(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const found = walk(blocks(markup)).filter((n) => String(n.attrs.url || '').replace(/\/?$/, '/') === OLD);
  if (!found.length) return { markup, changed: false, note: 'the menu has no Notes link' };
  if (found.length !== 1 || found[0].name !== 'core/navigation-link') throw new Error('the menu has more than one Notes link: change it in Minn Admin');
  const { start, end, attrs } = found[0];
  const out = `${markup.slice(0, start)}<!-- wp:navigation-link ${JSON.stringify({ ...attrs, label: 'Early beginnings', url: NEW })} /-->${markup.slice(end)}`;
  blocks(out); // still closes
  return { markup: out, changed: true, note: 'Notes became Early beginnings' };
}

/** What each page says instead, by its slug: [old words, new words]. The same words are in tools/{project,restoration,new-content}/to-minn.mjs. */
export const WORDS = {
  project: [
    [`<a href="${OLD}">Notes</a>`, `<a href="${NEW}">Early beginnings</a>`],
    ['What changed in the game, written up as each piece landed.', 'How the game was made, from a box of leftovers in July to the first release in October.'],
  ],
  restoration: [[`<a href="${OLD}">Build notes</a> for the nights before that`, `<a href="${NEW}">Early beginnings</a> for the nights before that`]],
  originals: [[`The <a href="${OLD}">Notes</a> say when something ships.`, `<a href="/whats-new/">What's New</a> says when something ships.`]],
};

export function reword(html, pairs) {
  let out = String(html);
  for (const [from, to] of pairs) out = out.replaceAll(from, to);
  if (out.includes(`href="${OLD}`)) throw new Error('the page still links the Notes: change it in Minn Admin');
  return { markup: out, changed: out !== html, note: out === html ? 'nothing to change' : 'names what took the Notes\' place' };
}

/** The 21 notes, by address. */
export const NOTES = JSON.parse(readFileSync(new URL('../changelog/posts.json', import.meta.url), 'utf8')).posts.map((p) => p.slug);

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (!args.site && !args.live) throw new Error('usage: (--site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const list = (type) => JSON.parse(wp(['post', 'list', `--post_type=${type}`, '--post_status=publish', '--fields=ID,post_date,post_name', '--format=json']) || '[]');
  const menus = list('wp_navigation').sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const pages = list('page');
  const jobs = [['menu', menus[0].ID, renameNotes], ...Object.entries(WORDS).flatMap(([slug, pairs]) => {
    const page = pages.find((p) => p.post_name === slug);
    return page ? [[`page ${slug}`, page.ID, (html) => reword(html, pairs)]] : [];
  })];
  for (const [what, id, change] of jobs) {
    const read = () => wp(['post', 'get', String(id), '--field=post_content']).replace(/\n$/, '');
    const out = change(read());
    console.log(`${what} ${id}: ${out.note}`);
    if (!out.changed || !args.write) continue;
    wp(['post', 'update', String(id), '-'], out.markup);
    if (read() !== out.markup) throw new Error(`${what} ${id} reads back different from what was written: check it in Minn Admin`);
    console.log(`${what} ${id} written and read back`);
  }
  const posts = list('post');
  const others = posts.filter((p) => !NOTES.includes(p.post_name));
  const down = [...posts.filter((p) => NOTES.includes(p.post_name)), ...pages.filter((p) => p.post_name === 'changelog')].map((p) => String(p.ID));
  console.log(`to draft: ${down.length ? down.join(' ') : 'none left'}`);
  if (others.length) console.log(`left alone, not one of the notes: ${others.map((p) => `${p.ID} ${p.post_name}`).join(', ')}`);
  if (down.length && args.write) {
    // The Notes page stops being the posts page first, so nothing points at a draft.
    wp(['option', 'update', 'page_for_posts', '0']);
    wp(['post', 'update', ...down, '--post_status=draft']);
    const left = [...list('post'), ...list('page')].filter((p) => down.includes(String(p.ID)));
    if (left.length) throw new Error(`still published: ${left.map((p) => p.ID).join(' ')}`);
    console.log(`${down.length} are drafts now`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`early-beginnings: ${err.message}`); process.exit(1); }
}
