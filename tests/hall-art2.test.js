/**
 * Grok Bot's jobs 13 and 14 in the group halls (lane hallart, 2026-12-08; cut by tools/hall-art2/build.py):
 * the Forest halls' own buildings (inventions hall-forest-buildings), the build's three stages on the lot
 * and its thought icon (hall-build-stages), with job 15's timber frame as the Forest's stage 3 and job 17's
 * Meadow buildings and stages (hall-meadow-buildings; lane hallart2, 2026-12-08), the shrine's dais (hall-shrine), the vault, the crest's shields
 * and symbols and the ID card (group-hall-bank, group-crest), and the mascot behind ?hallmascot=1
 * (hall-mascot). The cut is checked against its drops, and every size and anchor the game uses against
 * built.json.
 *
 * Run: node --test tests/hall-art2.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FOREST_HALL_BUILDINGS, HALL_BUILDINGS, HALL_ENTRY_DX, hallBuildingFor, hallDoorSigns, isForestHall, HALL_ART_BUILDINGS, MEADOW_HALL_BUILDINGS, hallArt, hallOwnBuildings, isMeadowHall } from '../public/js/group-hall-upgrades.js?v=a3550cca';
import { HALL_ICONS, HALL_ICON_DEFAULT, HALL_ICON_SIZE, HALL_MASCOT, LOT_STAGES, hallIconChoice, hallMascotChoice, hallMascotPose, lotBuilding, lotStage, lotStageUrls } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { HALL_SHRINE_DAIS_ART, daisPlacement } from '../public/js/group-hall-shrine.js?v=d63060d1';
import { CREST_BOX, CREST_SHAPES, CREST_SHAPE_ART, CREST_SYMBOLS, crestSymbolUrl } from '../public/js/hall-extras.js?v=bbaba21e';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=0306700d';

const root = join(import.meta.dirname, '..');
const pub = (url) => join(root, 'public', url);
const built = JSON.parse(readFileSync(join(root, 'tools/hall-art2/built.json'), 'utf8'));
const piece = (name) => built.pieces[name];
const prov = JSON.parse(readFileSync(join(root, 'tools/provenance/made-sprites.json'), 'utf8')).sprites;
const briefs = process.env.GRODDLE_ART_BRIEFS || join(process.env.HOME || '', 'Documents/glitch-audit/research/art-briefs');
const haveDrops = existsSync(join(briefs, 'hall-buildings-2026-12-08/drop/A-shack.png'));

/** A WebP's size from its header (VP8L, VP8 or VP8X). */
function webpSize(buf) {
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
}

describe('hallart: the cut', () => {
  it('every piece is built at its 1x size, @2x or @3x exactly that times', () => {
    for (const [name, p] of Object.entries(built.pieces)) {
      assert.ok(p.files.length >= 1, name);
      for (const f of p.files) {
        const m = /@(\d)x\./.exec(f);
        const k = m ? Number(m[1]) : 1;
        assert.deepEqual(webpSize(readFileSync(pub(f))), { w: p.size[0] * k, h: p.size[1] * k }, f);
      }
    }
  });

  it('is what the drops cut to (tools/hall-art2/build.py --check)', { skip: haveDrops ? false : 'the art briefs are outside git' }, () => {
    execFileSync('python3.11', [join(root, 'tools/hall-art2/build.py'), '--check'], { cwd: root, env: { ...process.env, GRODDLE_ART_BRIEFS: briefs }, stdio: 'pipe' });
  });

  it('every shipped file has its provenance, CC0 through the ai-generated policy, its hash current', async () => {
    const { createHash } = await import('node:crypto');
    for (const name of Object.keys(built.pieces)) {
      const e = prov[name];
      assert.ok(e, `${name} in tools/provenance/made-sprites.json`);
      assert.equal(e.experiment, true, `${name} stays off the Made for Groddle section until kept`);
      assert.equal(e.licence, 'ai-generated', name);
      assert.match(e.tool, /GPT Image 2\.6 Sunburst via T3 Canvas/, name);
      assert.ok(!e.standIn, `${name}: no stand-in left`);
      assert.ok(!e.inputs.some((i) => /video|youtube/i.test(i)), `${name}: no input is a video frame`);
      for (const [file, sha] of [[e.file, e.sha256], [e.file1, e.sha256_1]]) {
        if (!file) continue;
        assert.ok(built.pieces[name].files.includes(file.replace(/^public\//, '')), file);
        assert.equal(createHash('sha256').update(readFileSync(join(root, file))).digest('hex'), sha, file);
      }
    }
  });
});

describe('hallart: the Forest buildings (job 13 A-C)', () => {
  const forest = Object.keys(HALL_STREET_JOBS).filter((j) => HALL_STREET_JOBS[j].hubId === '56');
  const meadow = Object.keys(HALL_STREET_JOBS).filter((j) => HALL_STREET_JOBS[j].hubId !== '56');

  it('go on the Forest halls only; the Meadow has its own (job 17)', () => {
    assert.ok(forest.length && meadow.length);
    assert.ok(forest.every(isForestHall) && !meadow.some(isForestHall));
    assert.equal(hallBuildingFor(0, forest[0]), null, 'the hut until the first upgrade');
    for (const l of [1, 2]) {
      assert.equal(hallBuildingFor(l, forest[0]), FOREST_HALL_BUILDINGS[l]);
      assert.equal(hallBuildingFor(l, meadow[0]), MEADOW_HALL_BUILDINGS[l]);
    }
  });

  it('match built.json: size, floor line, door and the signs on it', () => {
    for (const [l, name] of [[0, 'hall_forest_shack'], [1, 'hall_forest_clubhouse'], [2, 'hall_forest_mansion']]) {
      const b = FOREST_HALL_BUILDINGS[l];
      const p = piece(name);
      assert.deepEqual([b.w, b.h], p.size, name);
      assert.equal(b.foot, p.anchors.foot, name);
      assert.equal(b.door, p.anchors.door.dx, name);
      assert.equal(b.signs.boardTop, p.anchors.boardTop, name);
      assert.deepEqual([b.signs.plaque.dx, b.signs.plaque.h], [p.anchors.plaque.dx, p.anchors.plaque.h], name);
      assert.equal(b.src, `assets/sprites/made/group-hall/${name}@2x.webp`);
      assert.ok(existsSync(pub(b.src)), b.src);
    }
    assert.equal(hallDoorSigns(1, forest[0]), FOREST_HALL_BUILDINGS[1].signs);
    assert.notEqual(hallDoorSigns(1, meadow[0]), FOREST_HALL_BUILDINGS[1].signs);
  });

  it('the lot draws a Forest hall\'s own building, its floor where the placeholder\'s was', () => {
    const own = lotBuilding(0, FOREST_HALL_BUILDINGS[0]);
    assert.equal(own.src, FOREST_HALL_BUILDINGS[0].src);
    assert.ok(own.pw <= 600 && own.ph > 0);
    assert.equal(lotBuilding(0).sprite, 'group_hall_shack_placeholder_bea1');
    assert.equal(HALL_ENTRY_DX, -52, 'the door stands on the entry spot (the hut door -92, stepped 40)');
  });
});

describe('hallart2: the Meadow buildings (job 17 A-C)', () => {
  const meadow = Object.keys(HALL_STREET_JOBS).filter((j) => HALL_STREET_JOBS[j].hubId === '58');

  it('go on every Groddle Meadow hall (hub 58: Archimedes Acres and the four Meadow template halls); every hall has its region\'s', () => {
    assert.deepEqual(meadow.sort(), ['689', '690', '691', '692', '693']);
    assert.ok(meadow.every(isMeadowHall) && !meadow.some(isForestHall));
    for (const job of Object.keys(HALL_STREET_JOBS)) {
      assert.ok(['forest', 'meadow'].includes(hallArt(job)), job);
      assert.equal(hallOwnBuildings(job), HALL_ART_BUILDINGS[hallArt(job)]);
    }
    assert.equal(hallArt('9999'), '', 'a hall in neither region keeps Tiny Speck\'s placeholders');
    assert.equal(hallBuildingFor(1, '9999'), HALL_BUILDINGS[1]);
    for (const l of [1, 2]) assert.equal(hallDoorSigns(l, meadow[0]), MEADOW_HALL_BUILDINGS[l].signs);
  });

  it('match built.json: size, floor line, door, the signs on it and the shack\'s plank', () => {
    for (const [l, name] of [[0, 'hall_meadow_shack'], [1, 'hall_meadow_clubhouse'], [2, 'hall_meadow_mansion']]) {
      const b = MEADOW_HALL_BUILDINGS[l];
      const p = piece(name);
      assert.deepEqual([b.w, b.h], p.size, name);
      assert.equal(b.foot, p.anchors.foot, name);
      assert.equal(b.door, p.anchors.door.dx, name);
      assert.equal(b.signs.dx, b.door, name);
      assert.equal(b.signs.boardTop, p.anchors.boardTop, name);
      assert.deepEqual([b.signs.plaque.dx, b.signs.plaque.h], [p.anchors.plaque.dx, p.anchors.plaque.h], name);
      assert.equal(b.src, `assets/sprites/made/group-hall/${name}@2x.webp`);
      assert.equal(b.art, 'meadow');
      assert.ok(existsSync(pub(b.src)), b.src);
    }
    const { x, y, w, h } = MEADOW_HALL_BUILDINGS[0].plank;
    assert.deepEqual([x, y, w, h], piece('hall_meadow_shack').anchors.plank);
  });

  it('stand as the Forest set does: the same height, floor line, door and signs within a few px', () => {
    for (const l of [0, 1, 2]) {
      const f = FOREST_HALL_BUILDINGS[l];
      const m = MEADOW_HALL_BUILDINGS[l];
      const fp = piece(`hall_forest_${f.name}`).anchors;
      const mp = piece(`hall_meadow_${m.name}`).anchors;
      assert.equal(m.name, f.name);
      assert.ok(Math.abs(m.h - f.h) <= 15, `${m.name} height ${m.h} / ${f.h}`);
      assert.ok(Math.abs(m.w - f.w) <= 40, `${m.name} width ${m.w} / ${f.w}`);
      assert.ok(Math.abs(m.foot - f.foot) <= 4, `${m.name} floor line`);
      // The door the same size: its top and foot over the floor line within 15 px of the Forest's.
      assert.ok(Math.abs((mp.door.top - m.foot) - (fp.door.top - f.foot)) <= 15, `${m.name} door top`);
      assert.ok(Math.abs((mp.door.foot - m.foot) - (fp.door.foot - f.foot)) <= 15, `${m.name} door foot`);
      assert.ok(Math.abs((m.signs.boardTop - m.foot) - (f.signs.boardTop - f.foot)) <= 15, `${m.name} board`);
      assert.ok(Math.abs(m.signs.plaque.dx - f.signs.plaque.dx) <= 6, `${m.name} plaque`);
      assert.deepEqual(m.signs.board, f.signs.board, `${m.name} board between the same posts`);
    }
  });

  it('the lot draws a Meadow hall\'s own building', () => {
    const own = lotBuilding(0, MEADOW_HALL_BUILDINGS[0]);
    assert.equal(own.src, MEADOW_HALL_BUILDINGS[0].src);
    assert.ok(own.pw <= 600 && own.ph > 0);
  });
});

describe('hallart: the build stages (job 13 D) and the icon (job 22)', () => {
  it('three stages as the build goes past a third and two thirds; none before work begins', () => {
    assert.deepEqual([0, 0.01, 0.33, 1 / 3, 0.5, 2 / 3, 0.9, 1].map(lotStage), [0, 1, 1, 2, 2, 3, 3, 3]);
    assert.equal(LOT_STAGES.urls.length, 3);
    for (const [i, u] of LOT_STAGES.urls.entries()) {
      assert.ok(existsSync(pub(u)), u);
      assert.deepEqual(piece(`hall_build_stage_${i + 1}`).size, [LOT_STAGES.w, LOT_STAGES.h]);
    }
  });

  it('each region its own three on one canvas: the Forest\'s stage 3 job 15\'s frame, the Meadow\'s job 17 D', () => {
    assert.equal(lotStageUrls('forest'), LOT_STAGES.urls);
    assert.equal(lotStageUrls(''), LOT_STAGES.urls);
    assert.deepEqual(lotStageUrls('meadow'), [1, 2, 3].map((n) => `assets/sprites/made/group-hall/hall_meadow_stage_${n}@3x.webp`));
    for (const [i, u] of lotStageUrls('meadow').entries()) {
      assert.ok(existsSync(pub(u)), u);
      assert.deepEqual(piece(`hall_meadow_stage_${i + 1}`).size, [LOT_STAGES.w, LOT_STAGES.h]);
    }
    // Job 15's frame stands on stage 2's patch (as wide, within 4%), on the canvas's bottom.
    const [, fy, fw, fh] = piece('hall_build_stage_3').anchors.piece;
    assert.equal(fy + fh, LOT_STAGES.h);
    assert.ok(Math.abs(fw - piece('hall_build_stage_2').anchors.piece[2]) / LOT_STAGES.w < 0.04, `frame ${fw} wide`);
    assert.equal(prov.hall_build_stage_3.source.pack, 'research/art-briefs/hall-forest-frame-stage-2026-12-08 (outside git): README.md, prompt.txt, attach/, drop/model.txt');
  });

  it('the dome by default, the orb on ?hallicon=orb, 40 px', () => {
    assert.equal(HALL_ICON_DEFAULT, 'dome');
    assert.equal(hallIconChoice(''), 'dome');
    assert.equal(hallIconChoice('?hallicon=orb'), 'orb');
    assert.equal(hallIconChoice('?hallicon=teapot'), 'dome');
    for (const k of ['orb', 'dome']) {
      assert.ok(existsSync(pub(HALL_ICONS[k])), k);
      assert.deepEqual(piece(`hall_icon_${k}`).size, [HALL_ICON_SIZE, HALL_ICON_SIZE]);
      // Job 22 (Austin 2026-12-09): the redraw from CC0 references only, in place of Tiny Speck's stand-ins.
      assert.match(prov[`hall_icon_${k}`].source.pack, /^research\/art-briefs\/hall-icons-redraw-2026-12-08 /, k);
      const [, , pw, ph] = piece(`hall_icon_${k}`).anchors.piece;
      assert.ok(Math.max(pw, ph) === HALL_ICON_SIZE, `${k} fills the box on its long side`);
    }
    const [, , ow, oh] = piece('hall_icon_orb').anchors.piece;
    assert.ok(Math.abs(ow - oh) <= 1, 'the orb is round');
  });
});

describe('hallart: identity (job 14)', () => {
  it('the dais (job 19, the taller arch) holds a 151 x 188 shrine under its arch, the shrine on its top', () => {
    const p = piece('hall_shrine_dais');
    // Job 19's brief: about 340 x 460, the shrine's feet about 80 over the bottom, the arch well over its rim,
    // the posts close to it. The drop is 0.69 wide to tall, so it keeps 460 and is 318 wide, unstretched.
    assert.deepEqual(p.size, [318, 460]);
    assert.ok(Math.abs(p.size[0] / p.size[1] - 2177 / 3150) < 0.005, 'the drop\'s own shape');
    assert.ok(Math.abs(p.size[1] - p.anchors.stand[1] - 80) <= 10, 'the feet about 80 px over the bottom');
    const [ox, oy, ow, oh] = p.anchors.opening;
    assert.ok(oh - 188 >= 90, `the arch clears the shrine by ${oh - 188} px`);
    assert.ok(ow >= 117 + 2 * 12 && ow <= 151 + 2 * 20, `the posts close to the urn (${ow} px between them)`);
    assert.ok(Math.abs(ox + ow / 2 - p.anchors.stand[0]) <= 1, 'the shrine in the middle of the arch');
    assert.ok(Math.abs(p.anchors.medallion[2] - 64) <= 10, 'the medallion about 64 across');
    assert.match(prov.hall_shrine_dais.source.pack, /^research\/art-briefs\/hall-shrine-arch-2026-12-08 /);
    assert.deepEqual([HALL_SHRINE_DAIS_ART.w, HALL_SHRINE_DAIS_ART.h], p.size);
    assert.deepEqual([HALL_SHRINE_DAIS_ART.stand.x, HALL_SHRINE_DAIS_ART.stand.y], p.anchors.stand);
    assert.deepEqual([...HALL_SHRINE_DAIS_ART.medallion], p.anchors.medallion);
    const at = daisPlacement(1000, 500, 0.78);
    assert.equal(at.y + at.h, 500, 'its bottom on the floor');
    assert.ok(Math.abs(at.shrineY - (500 - (460 - 386) * 0.78)) < 1e-9);
    assert.ok(Math.abs(at.x + 159 * 0.78 - 1000) < 1e-9, 'centred on the shrine');
    assert.ok(188 <= HALL_SHRINE_DAIS_ART.stand.y - oy + 1, 'the shrine fits under the arch');
    assert.ok(oh > 0);
  });

  it('the shields and symbols, one box', () => {
    for (const s of CREST_SHAPES) for (const part of ['face', 'rim']) assert.deepEqual(piece(`crest_${s}_${part}`).size, [CREST_BOX.w, CREST_BOX.h]);
    assert.equal(CREST_SYMBOLS.length, 12);
    for (const s of CREST_SYMBOLS) {
      assert.deepEqual(piece(`crest_symbol_${s}`).size, [CREST_BOX.symbol, CREST_BOX.symbol]);
      assert.ok(existsSync(pub(crestSymbolUrl(s))), s);
    }
    assert.ok(Object.values(CREST_SHAPE_ART).every((a) => existsSync(pub(a.face)) && existsSync(pub(a.rim))));
  });

  it('the vault and the card at their built sizes', () => {
    assert.deepEqual(piece('hall_vault_closed').size, [140, 150]);
    assert.deepEqual(piece('hall_vault_open').size, [140, 150]);
    const card = piece('hall_id_card');
    assert.deepEqual(card.size, [358, 220], 'job 18: the 1.6 : 1 card, 220 tall');
    const src = readFileSync(join(root, 'public/js/features/hall-extras-feature.js'), 'utf8');
    assert.match(src, /photo: Object\.freeze\(\[37, 44, 97, 120\]\)/);
    assert.deepEqual(card.anchors.photo, [37, 44, 97, 120]);
    assert.deepEqual(card.anchors.crest, [202, 27, 64, 64]);
    assert.deepEqual(card.anchors.since, [154, 160, 125, 28]);
    assert.match(src, /since: Object\.freeze\(\[154, 160, 125, 28\]\)/);
    assert.match(src, /plates: Object\.freeze\(\[Object\.freeze\(\[156, 101, 167, 22\]\), Object\.freeze\(\[156, 132, 167, 22\]\)\]\)/);
    assert.doesNotMatch(src, /hx-placeholder|pile_of_currants/, 'no placeholder left');
  });

  it('the mascot shows only on ?hallmascot=1: idle, waving for a moment after a click, asleep at night', () => {
    assert.deepEqual(hallMascotChoice(''), { on: false, sleep: false });
    assert.deepEqual(hallMascotChoice('?hallmascot=1'), { on: true, sleep: false });
    assert.deepEqual(hallMascotChoice('?hallmascot=sleep'), { on: true, sleep: true });
    assert.equal(hallMascotPose({ now: 10_000 }), 'idle');
    assert.equal(hallMascotPose({ now: 10_000, night: true }), 'asleep');
    assert.equal(hallMascotPose({ now: 10_000, wavedAt: 9_000, night: true }), 'wave');
    assert.equal(hallMascotPose({ now: 10_000, wavedAt: 10_000 - HALL_MASCOT.waveMs }), 'idle');
    for (const pose of ['idle', 'wave', 'asleep']) {
      assert.ok(existsSync(pub(HALL_MASCOT.urls[pose])), pose);
      assert.deepEqual(piece(`hall_mascot_${pose}`).size, [HALL_MASCOT.w, HALL_MASCOT.h]);
    }
  });
});
