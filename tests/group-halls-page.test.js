import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { MINN_SECTIONS } from './minn-served.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = () => JSON.parse(readFileSync(join(root, 'public/group-halls/data.json'), 'utf8'));

describe('the Group Halls page (/group-halls/, tools/group-halls-page)', () => {
  it('has current data from the game: every lot, its two phases, the upgrades and the facts', async () => {
    execFileSync('node', [join(root, 'tools/group-halls-page/build-data.mjs'), '--check'], { stdio: 'ignore' });
    const d = data();
    const jobs = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8')).halls.jobs;
    assert.deepEqual(d.lots.map((l) => l.job).sort(), Object.keys(jobs).sort());
    assert.equal(d.facts.lots, Object.keys(jobs).length);
    const { soloNeed } = await import('../public/js/street-jobs.js?v=e1a110d6');
    assert.equal(d.facts.claim, soloNeed(d.facts.claimGlitch));
    for (const lot of d.lots) {
      assert.equal(lot.phases.length, 2, lot.name);
      assert.ok(lot.phases[0].items.length + lot.phases[0].work.length > 0, lot.name);
      assert.ok(d.regions.some((r) => r.lots.includes(lot.job)), lot.name);
      for (const w of lot.phases.flatMap((p) => p.work)) assert.ok(w.tool.name && (!w.skill || w.skill.name), `${lot.name} ${w.tool.id}`);
    }
    assert.equal(d.upgrades.length, d.facts.upgrades);
    // Each stage and building is the game's own sprite, drawn from its small page copy (pictures.mjs --art).
    const art = [...['glitch', 'forest', 'meadow'].flatMap((set) => d.buildings[set]), ...Object.values(d.stages.art).flat()];
    assert.equal(art.length, 15);
    for (const a of art) {
      assert.ok(existsSync(join(root, 'public', a.url)), a.url);
      assert.match(a.page, /^\/group-halls\/img\/art\/[a-z0-9_]+\.webp$/, a.url);
      assert.ok(existsSync(join(root, 'public', a.page)), a.page);
    }
  });

  it('marks each step\'s parts as Glitch\'s or new, every new part an inventions entry', async () => {
    const d = data();
    const register = new Set(JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8')).entries.map((e) => e.id));
    const { BANDS } = await import('../tools/group-halls-page/to-minn.mjs');
    assert.equal(d.steps.length, 9);
    for (const s of d.steps) {
      assert.ok(s.glitch.length + s.ours.length > 0, s.id);
      for (const o of s.ours) assert.ok(register.has(o.invention), `${s.id}: ${o.invention}`);
    }
    assert.equal(BANDS.length, d.steps.length + 1, 'nine steps and How to start');
  });

  it('has a file at both widths for every picture that is not a marked placeholder, from the game only', async () => {
    const d = data();
    const { SLOTS, WIDTHS } = await import('../tools/group-halls-page/pictures.mjs');
    assert.deepEqual(Object.keys(d.pictures), SLOTS.map((s) => s.slot));
    for (const slot of SLOTS) {
      assert.ok(slot.alt.length > 20, slot.slot);
      // Walkthroughs, the art lanes' shots and this page's own captures: never footage frames (not CC0).
      for (const src of slot.sources) assert.deepEqual(Object.keys(src).filter((k) => k !== 'crop').filter((k) => !['walk2', 'walk', 'art', 'own'].includes(k)), [], slot.slot);
      const pic = d.pictures[slot.slot];
      if (pic.placeholder) {
        assert.match(pic.waits, /shot/);
        continue;
      }
      assert.equal(pic.files.length, WIDTHS.length);
      for (const [i, f] of pic.files.entries()) {
        assert.ok(existsSync(join(root, 'public', f.url)), f.url);
        assert.ok(f.w <= WIDTHS[i], `${f.url} is ${f.w} wide`);
      }
    }
  });

  it('makes the page of core blocks with one block per figure and picture (to-minn.mjs)', async () => {
    const { groupHallsContent, BANDS, GUIDE } = await import('../tools/group-halls-page/to-minn.mjs');
    const { SLOTS } = await import('../tools/group-halls-page/pictures.mjs');
    const content = groupHallsContent();
    assert.doesNotMatch(content, /wp:html/);
    assert.doesNotMatch(content, /—/, 'no em dashes');
    for (const { slot } of SLOTS) assert.equal(content.split(`<!-- wp:groddle/group-halls-picture {"slot":"${slot}"} /-->`).length - 1, 1, slot);
    for (const s of data().steps) assert.equal(content.split(`<!-- wp:groddle/group-halls {"part":"origins","step":"${s.id}"} /-->`).length - 1, 1, s.id);
    for (const part of ['facts', 'lots', 'stages', 'buildings', 'upgrades', 'shrine']) assert.equal(content.split(`{"part":"${part}"}`).length - 1, 1, part);
    const bands = [...content.matchAll(/<section class="wp-block-group band[^"]*" id="([a-z]+)">/g)].map((m) => m[1]);
    for (const [id] of BANDS) assert.ok(bands.includes(id), id);
    for (const [, id] of content.matchAll(/<a href="#([a-z]+)">/g)) assert.ok(bands.includes(id), id);
    assert.ok(content.includes(`href="${GUIDE}"`), 'links the encyclopedia guide');
    assert.ok(MINN_SECTIONS.includes('group-halls/'), 'the folder holds only data and pictures; Minn serves the page');
  });

  it('draws every part and picture in the site, from blocks the theme declares', { skip: skipWithoutSite }, () => {
    const declared = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8')).blocks;
    assert.ok(declared.includes('groddle/group-halls') && declared.includes('groddle/group-halls-picture'));
    const parts = JSON.parse(readFileSync(join(SITE_DIR, 'blocks/group-halls/block.json'), 'utf8')).attributes.part.enum;
    const drawer = readFileSync(join(SITE_DIR, 'src/GroupHallsPage.php'), 'utf8');
    for (const part of parts) assert.match(drawer, new RegExp(`'${part}' => self::`), part);
    const steps = JSON.parse(readFileSync(join(SITE_DIR, 'blocks/group-halls/block.json'), 'utf8')).attributes.step.enum.filter(Boolean);
    assert.deepEqual(steps, data().steps.map((s) => s.id));
  });
});
