#!/usr/bin/env node
/**
 * Writes public/group-halls/data.json for the Group Halls page (/group-halls/, a Minn page made by
 * tools/group-halls-page/to-minn.mjs and drawn by groddle-afternoon-site src/GroupHallsPage.php).
 *
 * Everything on the page that is a number, a list or a picture comes from here, so no figure is typed
 * by hand in the page's words:
 * - lots: the ten hall projects (street-jobs.json `halls`, Tiny Speck's job classes, CC0), each with its
 *   street, region, claim, clock, second phase's wait and what each phase asks for at the halls'
 *   divisor (js/street-jobs.js soloNeed);
 * - stages and buildings: the build's three stages and the three buildings in each region, Tiny
 *   Speck's own placeholders beside ours (js/group-hall-lot.js, js/group-hall-upgrades.js);
 * - upgrades: the Community Garden and the Mining Area (js/group-hall-upgrades.js HALL_UPGRADES);
 * - facts: the small figures (groups a player may join, the open house's hour, the shop's boxes...);
 * - steps: for each step, what is Glitch's and what is new in Groddle. "New" rows name their entry in
 *   the R16 register (the build fails on an id the register lacks);
 * - pictures: each picture slot (tools/group-halls-page/pictures.mjs SLOTS) with the files
 *   pictures.mjs made in public/group-halls/img/, or a placeholder that says which shot it waits for.
 *
 *   node tools/group-halls-page/build-data.mjs          write data.json
 *   node tools/group-halls-page/build-data.mjs --check  exit 1 if data.json is stale
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageSize } from '../image-size.mjs';
import { SLOTS, IMG_DIR, SOURCES_FILE, WIDTHS, ART_DIR, artCopy } from './pictures.mjs';
import { HALL_STREETS, LOT_STAGES, LOT_BUILDINGS, LOT_TEXT, lotStageUrls } from '../../public/js/group-hall-lot.js?v=160f1a3e';
import { HALL_UPGRADES, FOREST_HALL_BUILDINGS, MEADOW_HALL_BUILDINGS, hallArt } from '../../public/js/group-hall-upgrades.js?v=7090a537';
import { SOLO_DIVISOR, soloNeed, WORK_UNIT_MS } from '../../public/js/street-jobs.js?v=e1a110d6';
import { GROUPS_MAX } from '../../public/js/groups.js?v=b09a480a';
import { OPEN_HOUSE_MS, ANNOUNCE_EVERY_MS, SHOP_BOXES } from '../../public/js/group-hall-social.js?v=040146d5';
import { CREST_SHAPES, CREST_SYMBOLS } from '../../public/js/hall-extras.js?v=31f3ae01';
import { HALL_SHRINE_GIANTS, HALL_SHRINE_PERKS } from '../../public/js/group-hall-shrine.js?v=c438fb2a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pub = join(root, 'public');
const out = join(pub, 'group-halls', 'data.json');
const json = (rel) => JSON.parse(readFileSync(join(pub, rel), 'utf8'));

/** The page's steps in order: what is Tiny Speck's (with its source) and what is ours (its inventions entry). */
export const STEPS = [
  {
    id: 'group',
    glitch: [
      ['Groups: make one, invite, join, leave, Public or Private', 'GameServerJS groups/*.js'],
      ['The Administrator and Member roles', 'GameServerJS groups/group.js'],
    ],
    ours: [
      ['The Officer role between them', 'group-hall-social'],
      ['A group bank every member can see', 'group-hall-bank'],
      ['A crest and a member ID card', 'group-crest'],
    ],
  },
  {
    id: 'lots',
    glitch: [
      ['The ten hall projects and the streets they stand on', 'glitch-locations jobs, items/group_hall_lot_marker.js'],
      ['The roped lot and its Group Location Marker sign', 'group_hall_lot_marker.swf'],
    ],
    ours: [],
  },
  {
    id: 'claim',
    glitch: [
      ['The claim, its currants and the 3-hour clock', 'quests/job_group_*.js claimReqs, duration'],
      ['The claim window\'s words', 'items/include/jobs.js'],
    ],
    ours: [['Plain words when a claim waits or is refused', 'project-refusal-words']],
  },
  {
    id: 'phase1',
    glitch: [
      ['What each lot\'s first phase asks for: items and tool work with a skill', 'quests/job_group_*.js'],
      ['Hire a hand for tool work you have no skill for, at its base cost in currants', 'job requirements\' base_cost'],
    ],
    ours: [
      ['Three build stages on the lot, and the hall\'s own thought icon', 'hall-build-stages'],
      ['Everything given comes back by mail if the clock runs out', 'group-hall-clock-refund'],
    ],
  },
  {
    id: 'phase2',
    glitch: [
      ['The second phase, its wait and what it asks for', 'quests/job_*.js'],
      ['Hire a hand for tool work you have no skill for, at its base cost in currants', 'job requirements\' base_cost'],
    ],
    ours: [],
  },
  {
    id: 'built',
    glitch: [['A finished project made the group the owner of its hall', 'quests/quest.js']],
    ours: [
      ['The finished lot keeps the group\'s name', 'group-hall-owned'],
      ['Each region\'s own hall buildings', 'hall-forest-buildings'],
      ['The Meadow halls\' buildings', 'hall-meadow-buildings'],
      ['A hall street for every lot (Tiny Speck\'s were never archived)', 'group-hall-street-templates'],
    ],
  },
  {
    id: 'hall',
    glitch: [
      ['The Community Machine Room: its machines and its bonus', 'the Meadow\'s public machine room, machine_base'],
      ['The bookcase and every piece of home furniture', 'glitch-items furniture'],
    ],
    ours: [
      ['The members\' own machine room in the hall', 'group-hall-machine-room'],
      ['The Hall Room, decorating and the Group Cabinet', 'group-hall-social'],
      ['The hall room\'s look and its six starter pieces', 'group-hall-interior-art'],
      ['The charter wall', 'hall-charter'],
      ['Books and the Bookcase', 'hall-books'],
      ['The weekly Giant\'s Request', 'hall-giants-request'],
    ],
  },
  {
    id: 'upgrades',
    glitch: [
      ['The upgrade projects\' asks (Tiny Speck\'s hall job classes)', 'quests/job_group_*.js'],
      ['The clubhouse and mansion placeholders', 'group_hall_*_placeholder decos'],
    ],
    ours: [
      ['The Community Garden and the Mining Area', 'group-hall-upgrades'],
      ['The building that grows with them', 'group-hall-buildings'],
      ['A weekly mystery seed in the garden', 'hall-mystery-seed'],
    ],
  },
  {
    id: 'together',
    glitch: [['Shrines, their Giants and donating', 'GameServerJS shrines']],
    ours: [
      ['Open house and the members\' shop', 'group-hall-social'],
      ['The shared hopper in the machine room', 'group-hall-hopper'],
      ['The group bank', 'group-hall-bank'],
      ['The crest and ID card', 'group-crest'],
      ['A shrine to the group\'s own Giant, with group favor and perks', 'hall-shrine'],
      ['A hall with no members stands 7 days, then its lot opens again', 'group-hall-no-members'],
    ],
  },
];

const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** The names and pages the lists link to: items from the encyclopedia's item data, skills from skills.json. */
function namers() {
  const items = new Map(json('encyclopedia/items/data.json').items.map((i) => [i.id, i.name]));
  const skills = json('assets/content/skills.json');
  const family = new Map();
  for (const s of Object.values(skills)) family.set(s.name, (family.get(s.name) || 0) + 1);
  const page = (section, id) => (existsSync(join(pub, 'encyclopedia', section, id, 'index.html')) ? `/encyclopedia/${section}/${id}/` : '');
  return {
    item: (id) => {
      const name = items.get(id);
      if (!name) throw new Error(`no item name for ${id} (encyclopedia/items/data.json)`);
      return { id, name, url: page('items', id) };
    },
    skill: (id) => {
      const s = skills[id];
      const url = page('skills', id);
      // A skill skills.json lacks (Better Learning, js/better-learning.js) is named by its encyclopedia page.
      const titled = !s && url ? /<h1[^>]*>([^<]+)/.exec(readFileSync(join(pub, url, 'index.html'), 'utf8'))?.[1]?.trim() : '';
      if (!s && !titled) throw new Error(`no skill ${id} in skills.json or the encyclopedia`);
      return { id, name: s ? (family.get(s.name) > 1 && s.level ? `${s.name} ${ROMAN[s.level] || s.level}` : s.name) : titled, url };
    },
    street: (name) => ({ name, url: page('streets', slugOf(name)) }),
  };
}

/** One phase's asks at the halls' divisor: items, tool work (each with its skill), currants. */
function asks(cls, n) {
  const items = [];
  const work = [];
  let currants = 0;
  for (const r of cls.requirements || []) {
    const num = soloNeed(r.num, SOLO_DIVISOR);
    // One row per thing: a class that asks for the same thing in two buckets (the Mining Area's Urth Blocks) is summed.
    const had = r.type === 'item' ? items.find((i) => i.id === r.classId) : null;
    if (had) had.num += num;
    else if (r.type === 'item') items.push({ ...n.item(r.classId), num });
    else if (r.type === 'work') work.push({ tool: n.item((r.classIds?.length ? r.classIds : [r.classId])[0]), skill: r.skill ? n.skill(r.skill) : null, num, verb: r.verb || '' });
    else if (r.type === 'currants') currants += num;
  }
  return { items, work, currants };
}

/** A game sprite with its page copy (pictures.mjs --art), when there is one. */
const pictureOf = (url, w, h) => ({ url, w, h, page: existsSync(join(ART_DIR, artCopy(url))) ? `/group-halls/img/art/${artCopy(url)}` : '' });
const buildingUrl = (b) => b.src || `assets/decos/groddle/${b.sprite}.webp`;
const building = (b) => pictureOf(buildingUrl(b), b.w, b.h);

/** Every stage and building sprite the page draws (pictures.mjs --art makes their page copies). */
export function hallArtUrls() {
  const stages = ['forest', 'meadow'].flatMap((art) => lotStageUrls(art));
  const sets = [LOT_BUILDINGS, FOREST_HALL_BUILDINGS, MEADOW_HALL_BUILDINGS].flatMap((set) => [0, 1, 2].map((l) => buildingUrl(set[l])));
  return [...new Set([...stages, ...sets])];
}

/** The pictures: each slot's files from pictures.mjs, else a placeholder naming the shot it waits for. */
function pictures() {
  const sources = existsSync(SOURCES_FILE) ? JSON.parse(readFileSync(SOURCES_FILE, 'utf8')) : {};
  const outSlots = {};
  for (const slot of SLOTS) {
    const made = sources[slot.slot];
    const files = made ? WIDTHS.map((w) => join(IMG_DIR, `${slot.slot}-${w}.webp`)) : [];
    if (made && files.every((f) => existsSync(f))) {
      const sizes = files.map((f) => imageSize(readFileSync(f)));
      outSlots[slot.slot] = {
        alt: slot.alt,
        from: made.from,
        shot: made.shot,
        files: WIDTHS.map((w, i) => ({ url: `/group-halls/img/${slot.slot}-${w}.webp`, w: sizes[i].w, h: sizes[i].h })),
      };
    } else {
      const wants = slot.sources.find((s) => s.walk2)?.walk2 || '';
      outSlots[slot.slot] = { alt: slot.alt, placeholder: true, waits: wants ? `walk2 shot ${wants}` : 'a new shot' };
    }
  }
  return outSlots;
}

export function groupHallsData() {
  const sj = json('assets/content/street-jobs.json');
  const n = namers();
  const lots = Object.entries(sj.halls.jobs)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([job, j]) => {
      const street = HALL_STREETS[job];
      if (!street) throw new Error(`hall ${job} has no street in HALL_STREETS`);
      const phases = j.phases.map((ph) => {
        const cls = sj.halls.classes[ph.classTsid];
        if (!cls) throw new Error(`hall ${job}: no class ${ph.classTsid}`);
        return { title: cls.title === 'Excavate_Group' ? ph.label : cls.title, label: ph.label, waitMinutes: Math.round((ph.delaySeconds || 0) / 60), ...asks(cls, n) };
      });
      return {
        job,
        ...n.street(street.name),
        region: j.hub,
        art: hallArt(job) || '',
        claim: soloNeed(j.claim.find((c) => c.type === 'currants')?.num || 0, SOLO_DIVISOR),
        clockMinutes: j.duration,
        phases,
      };
    });
  const regions = [...new Set(lots.map((l) => l.region))].map((name) => ({ name, art: lots.find((l) => l.region === name).art, lots: lots.filter((l) => l.region === name).map((l) => l.job) }));
  const upgrades = HALL_UPGRADES.map((u) => {
    const cls = sj.halls.classes[u.classTsid];
    if (!cls) throw new Error(`upgrade ${u.key}: no class ${u.classTsid}`);
    return { key: u.key, level: u.level, title: u.title, desc: u.desc, adds: u.counts, building: LOT_BUILDINGS[u.level].name, ...asks(cls, n) };
  });
  const level = (set) => [0, 1, 2].map((l) => ({ name: LOT_BUILDINGS[l].name, ...building(set[l]) }));
  const claims = [...new Set(lots.map((l) => l.claim))];
  const clocks = [...new Set(lots.map((l) => l.clockMinutes))];
  const waits = lots.map((l) => l.phases[1]?.waitMinutes ?? 0);
  const usualWait = waits.slice().sort((a, b) => waits.filter((x) => x === b).length - waits.filter((x) => x === a).length)[0];
  const registry = new Map(JSON.parse(readFileSync(join(root, 'tools', 'inventions', 'inventions.json'), 'utf8')).entries.map((e) => [e.id, e]));
  const steps = STEPS.map((s) => ({
    id: s.id,
    glitch: s.glitch.map(([label, source]) => ({ label, source })),
    ours: s.ours.map(([label, id]) => {
      if (!registry.has(id)) throw new Error(`step ${s.id}: no inventions entry ${id}`);
      return { label, invention: id };
    }),
  }));
  return {
    about: 'The Group Halls page\'s figures, lists and pictures (/group-halls/). Written by tools/group-halls-page/build-data.mjs from the game\'s hall data; do not edit by hand.',
    lot: { label: LOT_TEXT.label, verb: LOT_TEXT.verb },
    facts: {
      lots: lots.length,
      claim: claims.length === 1 ? claims[0] : null,
      claimGlitch: sj.halls.jobs[lots[0].job].claim.find((c) => c.type === 'currants')?.num || 0,
      divisor: SOLO_DIVISOR,
      clockMinutes: clocks.length === 1 ? clocks[0] : null,
      phase2WaitMinutes: usualWait,
      phase2WaitOdd: lots.filter((l) => (l.phases[1]?.waitMinutes ?? 0) !== usualWait).map((l) => ({ street: l.name, minutes: l.phases[1]?.waitMinutes ?? 0 })),
      workSeconds: WORK_UNIT_MS / 1000,
      groupsMax: GROUPS_MAX,
      upgrades: upgrades.length,
      openHouseMinutes: OPEN_HOUSE_MS / 60000,
      announceHours: ANNOUNCE_EVERY_MS / 3600000,
      shopBoxes: SHOP_BOXES,
      crestShapes: CREST_SHAPES.length,
      crestSymbols: CREST_SYMBOLS.length,
      giants: HALL_SHRINE_GIANTS.length,
      shrinePerks: HALL_SHRINE_PERKS.map((p) => ({ label: p.label, favor: p.favor })),
    },
    regions,
    lots,
    stages: {
      w: LOT_STAGES.w,
      h: LOT_STAGES.h,
      from: ['work has begun', 'past a third', 'past two thirds'],
      art: Object.fromEntries(regions.map((r) => [r.art, lotStageUrls(r.art).map((u) => pictureOf(u, LOT_STAGES.w, LOT_STAGES.h))])),
    },
    buildings: { glitch: level(LOT_BUILDINGS), forest: level(FOREST_HALL_BUILDINGS), meadow: level(MEADOW_HALL_BUILDINGS) },
    upgrades,
    steps,
    pictures: pictures(),
  };
}

async function main() {
  const data = groupHallsData();
  const text = `${JSON.stringify(data, null, 1)}\n`;
  if (process.argv.includes('--check')) {
    const now = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (now !== text) {
      console.error(`${out} is stale: run node tools/group-halls-page/build-data.mjs`);
      process.exit(1);
    }
    console.log(`public/group-halls/data.json is current (${data.lots.length} lots, ${Object.values(data.pictures).filter((p) => !p.placeholder).length} pictures)`);
    return;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  const waiting = Object.entries(data.pictures).filter(([, p]) => p.placeholder).map(([k]) => k);
  console.log(`wrote public/group-halls/data.json (${data.lots.length} lots, ${waiting.length} picture placeholders${waiting.length ? `: ${waiting.join(', ')}` : ''})`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
