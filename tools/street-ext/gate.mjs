#!/usr/bin/env node
/**
 * STREET EXTENSIONS GATE (Austin 2026-12-03, v0.92.0 call "edges": ship the busiest streets whose
 * extensions pass the edge check; every street that fails or is not checked keeps its v0.91.0 edge).
 * Reads an edge sweep's runs (tools/edge-sweep/sweep.mjs --out=<root>/<after|before>-<screen>) and
 * writes tools/street-ext/gate.json: per street, per gate screen (the rail screen where its root swept it), the defect classes past its right
 * end before (main, v0.91.0) and after (this branch), the hash of the extension file the sweep drew,
 * and `pass`: swept at every screen, before and after, with no class after that was not there before
 * (tools/edge-sweep/known.json's reviewed ends allowed; `foreign`, colours past the end the street
 * never had, read from the sweep's end pictures with ImageMagick). tools/street-ext/build.mjs ships only passing
 * streets, and only while their file is the one swept (fileHash).
 *
 *   node tools/street-ext/gate.mjs --sweep=<root> [--streets-file=<file>]   write gate.json
 *   node tools/street-ext/gate.mjs --sweep=<root> --merge                    add this sweep's streets to gate.json,
 *       keeping every other street's record as it is (a later sweep of more streets, or of a few again)
 *   node tools/street-ext/gate.mjs --report                                 counts of the current gate
 *
 * The sweep's `after` must be a build of every street (build.mjs --all) at this builder version.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOREIGN_MIN, STEP_OK_MAX, edgeDefects, endClipX, foreignShare, knownFor, slabDefect } from '../edge-sweep/score.mjs';
import { BUILDER_VERSION, GATE_PATH, availableDecos, extensionFile, fileHash, readGate, readVetoed } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** The screens the gate needs (tools/edge-sweep/sweep.mjs SCREENS). */
export const GATE_SCREENS = Object.freeze(['austin', 'fhd-wide', 'qhd-original', 'phone', 'rail', 'rail-1440']);
/**
 * RAIL (v0.94, #993): the screens every sweep root has. `rail` came later: a root that swept it
 * (an after-rail run) is gated on it too; an earlier root's records stand on the four.
 */
export const GATE_SCREENS_BEFORE_RAIL = Object.freeze(['austin', 'fhd-wide', 'qhd-original', 'phone']);
/** RAIL 1440 (#1114): the screens added after the four, each gated where a root swept it (an after-<screen> run). */
export const GATE_SCREENS_LATER = Object.freeze(['rail', 'rail-1440']);
/** PURE: the screens a root or a record is gated on: the four, and each later screen `has` says it swept. */
export function gatedScreens(has) {
  return [...GATE_SCREENS_BEFORE_RAIL, ...GATE_SCREENS_LATER.filter((sc) => has(sc))];
}
/** The classes the gate weighs (a step at the join is part of seam). */
export const GATE_CLASSES = Object.freeze(['streaks', 'flat', 'seam', 'doubles', 'bare', 'foreign', 'slab']);
/** Each gate screen's view width in CSS px (tools/edge-sweep/sweep.mjs SCREENS). */
export const GATE_SCREEN_W = Object.freeze({ austin: 1000, 'fhd-wide': 1920, 'qhd-original': 2560, phone: 874, rail: 1912, 'rail-1440': 1440 });

/**
 * PURE: one street's verdict from its scores per screen ({ before, after } sweep records): the
 * classes each side and `pass` (every screen swept both ways, no error, nothing new after).
 */
export function verdict(perScreen, known = {}, tsid = '', gated = GATE_SCREENS) {
  const screens = {};
  let pass = true;
  const fresh = [];
  for (const sc of gated) {
    const s = perScreen[sc] || {};
    if (!s.before?.score || !s.after?.score) {
      pass = false;
      screens[sc] = { missing: true };
      continue;
    }
    const before = edgeDefects(s.before.score).filter((c) => GATE_CLASSES.includes(c));
    const after = edgeDefects(s.after.score).filter((c) => GATE_CLASSES.includes(c));
    // Colours past the end that the street never had (score.mjs foreignShare): new by definition.
    if (s.after.foreign >= FOREIGN_MIN) after.push('foreign');
    // SLAB (lane ext9): the backstop showing as a block past the end (a sweep from ext9 on measures it).
    if (slabDefect(s.after.slab)) after.push('slab');
    const allowed = new Set([...before, ...(knownFor(known, sc)[tsid] || [])]);
    let added = after.filter((c) => !allowed.has(c));
    // SMALL STEP, OLD COMPANY (lane ext6): score.mjs lets a small step (8 to STEP_OK_MAX px, no hard
    // edge run) be only at an end with nothing else wrong; a class the end already had before (the
    // old edge's flat band beside Brinlow Vale's mound) is not something this extension brought.
    const a = s.after.score;
    const smallStep = added.length === 1 && added[0] === 'seam' && a.seam < 60 && a.step <= STEP_OK_MAX;
    if (smallStep) added = [];
    if (added.length) {
      pass = false;
      fresh.push(...added.map((c) => `${sc}:${c}`));
    }
    // The record says when the small step let the seam by, so a reader of gate.json sees why it passed.
    screens[sc] = { before, after, ...(smallStep ? { smallStep: true } : {}) };
  }
  return { pass, screens, ...(fresh.length ? { fails: fresh } : {}) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
  }));
  if (args.report) {
    const g = readGate();
    const all = Object.values(g.streets || {});
    const fails = {};
    for (const r of all) for (const f of r.fails || []) fails[f.split(':')[1]] = (fails[f.split(':')[1]] || 0) + 1;
    console.log(JSON.stringify({ builder: g.builder, streets: all.length, pass: all.filter((r) => r.pass).length, missing: all.filter((r) => Object.values(r.screens || {}).some((s) => s.missing)).length, fails }));
    process.exit(0);
  }
  const root = String(args.sweep || '');
  const load = (which, sc) => {
    const p = join(root, `${which}-${sc}`, 'scores.json');
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
  };
  // RAIL: a root is gated on the four, and on each later screen it has an after run for (rail, rail-1440).
  const gated = gatedScreens((sc) => existsSync(join(root, `after-${sc}`)));
  const runs = Object.fromEntries(gated.map((sc) => [sc, { before: load('before', sc), after: load('after', sc) }]));
  const known = JSON.parse(readFileSync(join(ROOT, 'tools/edge-sweep/known.json'), 'utf8'));
  let tsids = [...new Set(gated.flatMap((sc) => Object.keys(runs[sc].after)))];
  if (args['streets-file']) {
    const want = new Set(readFileSync(String(args['streets-file']), 'utf8').split(/[\s,]+/).filter(Boolean));
    tsids = tsids.filter((t) => want.has(t));
  }
  const available = availableDecos();
  // The end pictures as RGB (ImageMagick), for the foreign class.
  const rgb = (path) => {
    const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', path], { encoding: 'utf8' }).trim().split(' ').map(Number);
    return { width: w, height: h, data: execFileSync('magick', [path, '-depth', '8', 'rgb:-'], { maxBuffer: 64 << 20 }) };
  };
  const foreignOf = (sc, tsid, rec) => {
    const a = join(root, `after-${sc}`, 'ends', `${tsid}.jpg`);
    const b = join(root, `before-${sc}`, 'ends', `${tsid}.jpg`);
    if (!existsSync(a) || !existsSync(b)) return 0;
    // OWN COLOURS, ANY SCREEN (lane ext7): the street's before pictures at its other gate screens are its own colours too.
    const more = gated.filter((o) => o !== sc).map((o) => join(root, `before-${o}`, 'ends', `${tsid}.jpg`)).filter((p) => existsSync(p)).map(rgb);
    const share = foreignShare(rgb(b), rgb(a), rec.endCss - endClipX(rec, GATE_SCREEN_W[sc]), { more });
    return Math.round(share * 1e4) / 1e4;
  };
  const streets = {};
  for (const tsid of tsids.sort()) {
    const text = extensionFile(tsid, available);
    const usable = Object.values(JSON.parse(text).right.layers).some((l) => l.length > 0);
    // An after score whose page drew no extension (a build without it) was not a sweep of this file.
    const drew = (r) => !usable || !r?.score || Boolean(r.ext) || !r.past;
    const per = Object.fromEntries(gated.map((sc) => {
      const before = runs[sc].before[tsid];
      let after = drew(runs[sc].after[tsid]) ? runs[sc].after[tsid] : undefined;
      if (after?.score && before?.score && after.past) after = { ...after, foreign: foreignOf(sc, tsid, after) };
      return [sc, { before, after }];
    }));
    const foreign = Object.fromEntries(gated.filter((sc) => per[sc].after?.foreign > 0).map((sc) => [sc, per[sc].after.foreign]));
    streets[tsid] = { file: fileHash(text), ...verdict(per, known, tsid, gated), ...(Object.keys(foreign).length ? { foreign } : {}) };
  }
  // --merge: the streets this sweep scored replace their records; every other street keeps its own.
  if (args.merge) {
    const old = readGate();
    if (old.builder !== undefined && old.builder !== BUILDER_VERSION) throw new Error(`gate.json is builder ${old.builder}, this is ${BUILDER_VERSION}: sweep every street again`);
    for (const [t, r] of Object.entries(old.streets || {})) if (!(t in streets)) streets[t] = r;
  }
  const sorted = Object.fromEntries(Object.keys(streets).sort().map((t) => [t, streets[t]]));
  const gate = {
    about: 'Street extensions that passed the edge sweep (tools/street-ext/gate.mjs): only these ship (tools/street-ext/build.mjs). Per street: the swept file, per screen the defect classes past the right end before (v0.91.0) and after, pass.',
    builder: BUILDER_VERSION,
    screens: GATE_SCREENS,
    streets: sorted,
  };
  writeFileSync(GATE_PATH, `${JSON.stringify(gate)}\n`);
  const n = Object.values(sorted);
  console.log(`gate: ${n.length} streets, ${n.filter((r) => r.pass).length} pass`);
  // VETOED (lane ext9): a pass on the veto list still never ships (build.mjs); say so.
  const vetoed = readVetoed();
  const held = Object.keys(sorted).filter((t) => sorted[t].pass && vetoed.has(t));
  if (held.length) console.log(`gate: ${held.length} of them vetoed by eye (tools/street-ext/vetoed.json), not shipped: ${held.join(' ')}`);
}
