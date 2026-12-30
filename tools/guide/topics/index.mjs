/**
 * The Guide's contents (/guide/): its groups in order and the topics in each. A topic is a file here,
 * <slug>.mjs, with a default export (the shape is in ../README.md); one that is not written yet is left out.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const GROUPS = Object.freeze([
  { id: 'screen', title: 'Your screen', lead: 'What everything on the screen is, and how to set it up your way.', topics: ['the-screen', 'controls', 'keyboard', 'phones-and-tablets', 'settings', 'classic-interface'] },
  { id: 'things', title: 'Your things', lead: 'The pack, bags, tools, and what you can do with an item.', topics: ['pack-and-bags', 'key-ring', 'menus-and-items', 'find-anything', 'making-things'] },
  { id: 'world', title: 'Getting around', lead: 'The Map, routes, and faster ways to travel.', topics: ['the-map', 'routes-and-travel'] },
  { id: 'growing', title: 'Growing', lead: 'Quests, skills, imagination, badges and favor.', topics: ['quests', 'skills-and-imagination', 'badges-and-feats', 'giants-and-buffs', 'calendar-and-projects'] },
  { id: 'trading', title: 'Buying and selling', lead: 'Vendors, auctions, trades and mail.', topics: ['vendors', 'auctions-and-trades', 'mail'] },
  { id: 'home', title: 'Home', lead: 'Decorating, growing a yard, and who may come in.', topics: ['decorating', 'yard-and-street', 'storage-and-machines', 'homes-and-doors', 'home-layouts'] },
  { id: 'people', title: 'Other players', lead: 'Chat, buddies, parties and groups.', topics: ['chat', 'player-cards-and-buddies', 'parties-and-groups', 'group-halls'] },
  { id: 'look', title: 'Your look and your pictures', lead: 'The character builder, outfits and Camera Mode.', topics: ['character-builder', 'camera-mode'] },
  { id: 'lab', title: 'New and in testing', lead: 'What testers are trying now. Any of it may change.', topics: ['testers-lab', 'currants-ledger', 'community-maps'] },
]);

export async function loadTopics({ only = null } = {}) {
  const out = [];
  for (const g of GROUPS) {
    for (const slug of g.topics) {
      if (only && !only.includes(slug)) continue;
      const file = join(here, `${slug}.mjs`);
      if (!existsSync(file)) continue;
      const topic = (await import(file)).default;
      out.push({ ...topic, slug, group: g.id });
    }
  }
  return out;
}
