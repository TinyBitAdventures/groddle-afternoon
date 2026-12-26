/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md): cli.mjs's maps mode. With
 * `--site <url>` (or GRODDLE_MAP_SITE) the CLI works on the player's own maps through the
 * groddle/v1/maps/ routes with a map key from the environment (GRODDLE_MAP_KEY, or --map-key-env
 * <NAME>), so an agent with a clone of the public game repo can use the same commands the admin
 * builder's agents use. The readme for agents (docs/maps/agents.md, served at /maps/agents.md)
 * shows every command beside its raw HTTP.
 *
 * What changes in maps mode:
 * - new --title T [--fork <tsid>]: the site names the map (m<user id>-<6 hex>) and makes its hub;
 * - me, archive, shared: the maker's own routes; guide asks the site (maps/guide) and falls back
 *   to this checkout's guide with the player limits;
 * - asset add <file> --name <words> --dedicate-cc0: the player's art route (POST
 *   maps/drafts/{id}/art), then its asset.set through ops;
 * - validate: this checkout's validator (public/js/builder/validate.js) with the community profile.
 *   The site answers POST maps/drafts/{id}/validate with 501 maps_validate_local {how, context}
 *   (its PHP does not keep the validator twice), and context is what the draft does not hold
 *   (owner, artUsage, basedOn, ownLabels); a site that answers a report is taken at its word;
 * - render: on this machine from the pulled map, own art from --art <folder>;
 * - play: checks the play route opens and prints /play/?mapdraft=<id>&street=<key>;
 * - every write is checked against the player allowlist first (js/builder/player-mode.js
 *   playerRefusal), and the hub map line a template street would add is left out (a map's hub is
 *   the site's);
 * - refused: push, link-world, hub map, history, restore, publish, sign, street fork (use
 *   new --fork), drafts --all.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { playerRefusal, mapPlayUrl, communityValidation } from '../../public/js/builder/player-mode.js?v=003f93e0';
import { partName, partRefusal, maxUploadBytes } from '../../public/js/builder/player-art.js?v=51affbe7';
import { PLAYER_LIMITS } from '../../public/js/builder/limits.js?v=05ead113';

/** Commands maps mode refuses, and what to do instead. */
export const MAPS_REFUSED = Object.freeze({
  push: 'A map is changed with ops (ops <file>), never replaced whole.',
  'link-world': 'A community map stays on its own: it cannot add a way in on the world\'s streets.',
  hub: 'A community map keeps its own hub: the site names it after the map.',
  history: 'A map\'s revisions are kept on the site; the map maker shows them.',
  restore: 'Restoring a revision is done in the map maker.',
  publish: 'Publishing is not part of community maps yet. Share a map with testers in the map maker.',
  sign: 'Map keys are bearer keys: send Authorization: Bearer <key>. There is nothing to sign.',
});

/** The commands maps mode adds or changes (for help). */
export const MAPS_HELP = `Maps mode (community maps: your own maps, with a map key; docs/maps/agents.md):
  node tools/builder/cli.mjs --site https://groddleafternoon.com <command> ...   (key from GRODDLE_MAP_KEY,
       or --map-key-env <NAME>; GRODDLE_MAP_SITE instead of --site)
  me                                          may you make maps, your maps, the limits
  drafts                                      your maps
  new --title T [--fork <shipped tsid>]       a new map (the site names it m<id>-<hex>); --fork copies a street
  street copy <shipped tsid>                  a copy of one of the game's streets into your map, to suggest changes to it
  archive [<id>]                              put a map away
  shared                                      the maps testers shared
  guide                                       the site's guide for agents (sizes, jump, limits, ops, allowlist)
  asset add <file> --name <words> --dedicate-cc0 [--file3 f --tool T --prompt P --inputs a,b --role r]
                                              your own picture into the map (CC0 only); place it as gz_u<id>_<words>
  assets                                      the map's own art and what it counts
  validate                                    the community profile's findings, checked here (exit 1 on an error)
  render --street k --art <folder> --out f.png   drawn here from the pulled map (needs Chrome)
  play [--street k]                           the play link
  Every street, place, set, rm, platform, wall, ladder, signpost, connect, arrivals, populate,
  effect, rumble, ground, ops, decos and style command works as in builder mode.`;

/** PURE: the play link for a map (the maker's Play button's address; js/builder/player-mode.js). */
export function mapsPlayLink(site, id, street, { kept = false } = {}) {
  return `${String(site).replace(/\/+$/, '')}${mapPlayUrl({ draft: id, street, kept })}`;
}

/**
 * The maps draft target: the builder's draft target (cli.mjs draftTarget, same paths), with the player
 * allowlist checked before anything is sent.
 */
export function mapsTarget(inner, makeError) {
  return {
    ...inner,
    zone: () => inner.zone(),
    write(build, note = '') {
      return inner.write((zone) => {
        const ops = build(zone);
        const why = playerRefusal(ops, zone);
        if (why) throw makeError(why, { code: 'maps_op_not_allowed', status: 403 });
        return ops;
      }, note);
    },
  };
}

/**
 * PURE: an art upload's body for the players' route from a file's bytes: the bare name (the site
 * adds gz_u<id>_), the file as base64, the CC0 dedication ("dedicateCC0": true, which a keyed
 * upload sends in place of the maker's tick; the site reads no cc0 field from a key), and
 * the optional tool, prompt, inputs and layer role.
 */
export function mapsArtBody({ name, file2, file3 = null, tool, prompt, inputs, role }) {
  return {
    name,
    file2: file2.toString('base64'),
    dedicateCC0: true,
    ...(file3 ? { file3: file3.toString('base64') } : {}),
    ...(typeof tool === 'string' && tool.trim() ? { tool: tool.trim().slice(0, 120) } : {}),
    ...(typeof prompt === 'string' && prompt.trim() ? { prompt: prompt.trim().slice(0, 4000) } : {}),
    ...(typeof inputs === 'string' && inputs.trim() ? { inputs: inputs.split(',').map((x) => x.trim()).filter(Boolean) } : {}),
    ...(typeof role === 'string' && role ? { role } : {}),
  };
}

/** The state file maps mode remembers the last map in (never the key). */
export function mapsStateFile(dir) {
  return join(dir, 'maps-state.json');
}

export function rememberMap(dir, id) {
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(mapsStateFile(dir), `${JSON.stringify({ draft: id })}\n`, { mode: 0o600 });
  } catch { /* nothing to remember */ }
}

export function rememberedMap(dir, env = {}) {
  if (env.GRODDLE_MAP_DRAFT) return env.GRODDLE_MAP_DRAFT;
  try {
    return JSON.parse(readFileSync(mapsStateFile(dir), 'utf8')).draft || null;
  } catch {
    return null;
  }
}

/**
 * Maps mode's own commands. Answers { out, text, exit } for a command it handles, or null to let
 * cli.mjs run the command over the maps target. ctx: { client, site, flags, args, draftId(),
 * target(), wrote(r, extra, words), makeError(message, extra), remember(id), env, builderGuide() }.
 */
export async function runMaps(cmd, ctx) {
  const { client, flags, args, makeError } = ctx;
  if (Object.prototype.hasOwnProperty.call(MAPS_REFUSED, cmd)) throw makeError(MAPS_REFUSED[cmd], { code: 'maps_not_here' });
  const enc = (id) => encodeURIComponent(id);

  switch (cmd) {
    case 'me': {
      const { data } = await client.call('GET', '/me');
      const n = Array.isArray(data.drafts) ? data.drafts.length : 0;
      const text = data.allowed ? `You may make maps: ${n} of ${data.maxDrafts} maps.${n ? `\n${data.drafts.map((d) => `  ${d.id.padEnd(16)} rev ${String(d.rev).padEnd(4)} ${d.title}`).join('\n')}` : ''}` : `Not allowed to make maps yet (${data.reason || 'not on the testers list'}).`;
      return { out: data, text, exit: 0 };
    }

    case 'drafts': {
      if (flags.all) throw makeError('drafts --all is the builder\'s. In maps mode you see your own maps.', { code: 'maps_not_here' });
      return null;
    }

    case 'new': {
      const title = typeof flags.title === 'string' ? flags.title.trim() : '';
      if (!title) throw makeError('new --title "<map name>" [--fork <shipped tsid>]: the site names the map.');
      const body = { title, ...(typeof flags.fork === 'string' ? { fork: flags.fork } : {}) };
      const { data } = await client.call('POST', '/drafts', { body });
      ctx.remember(data.id);
      const streets = (data.streets || []).map((s) => s.key);
      return { out: { id: data.id, rev: data.rev, title: data.title, hub: data.hub ? { id: data.hub.id, name: data.hub.name } : null, streets, basedOn: data.basedOn || null }, text: `${data.id} rev ${data.rev}  ${data.title}${streets.length ? `  streets ${streets.join(', ')}` : '  (no streets yet: street add --key k --label L --template meadow)'}`, exit: 0 };
    }

    case 'archive': {
      const id = args[0] || ctx.draftId();
      const { data } = await client.call('POST', `/drafts/${enc(id)}/archive`);
      return { out: data, text: `${id} archived.`, exit: 0 };
    }

    case 'shared': {
      const { data } = await client.call('GET', '/shared');
      const maps = Array.isArray(data?.maps) ? data.maps : [];
      return { out: maps, text: maps.map((m) => `${m.id.padEnd(16)} ${m.title}  by ${m.author?.name || '?'}  ${mapsPlayLink(ctx.site, m.id, m.streets?.[0]?.key || '')}`).join('\n') || 'No maps are shared yet.', exit: 0 };
    }

    case 'guide': {
      try {
        const { data } = await client.call('GET', '/guide');
        return { out: data, text: JSON.stringify(data, null, 1), exit: 0 };
      } catch (e) {
        if (![404, 501, 503].includes(e.status)) throw e;
        const out = { ...ctx.builderGuide(), playerLimits: PLAYER_LIMITS, from: 'this checkout (the site has no maps/guide)' };
        return { out, text: JSON.stringify(out, null, 1), exit: 0 };
      }
    }

    case 'street': {
      if (args[0] === 'fork') throw makeError('In maps mode a copy of one of the game\'s streets is made by the site: new --title T --fork <tsid>. To put one into a map you have: street copy <tsid>.', { code: 'maps_not_here' });
      return null;
    }

    case 'assets': {
      const id = ctx.draftId();
      const { data } = await client.call('GET', `/drafts/${enc(id)}/art`);
      const rows = data.art || [];
      const u = data.usage || { pieces: 0, bytes: 0 };
      return { out: data, text: [`${u.pieces} of ${data.artPieces ?? PLAYER_LIMITS.artPieces} pieces, ${(u.bytes / 1048576).toFixed(1)} of ${data.artMB ?? PLAYER_LIMITS.artMB} MB`, ...rows.map((a) => `  ${a.name.padEnd(32)} ${a.w}x${a.h} (draws ${Math.round(a.w / 2)}x${Math.round(a.h / 2)})${a.placed ? '' : '  not placed'}`)].join('\n'), exit: 0 };
    }

    case 'asset': {
      const files = args.slice(1);
      if (args[0] !== 'add' || !files.length || files.some((f) => !existsSync(f))) throw makeError('asset add <file> [<file> ...] --name <words> (one file) | --names a,b --dedicate-cc0');
      if (flags['dedicate-cc0'] !== true) throw makeError('Only CC0 art can go in a map. Add --dedicate-cc0 to say you made it (or it is already CC0) and dedicate it to the public domain (CC0 1.0).', { code: 'maps_art_cc0' });
      const id = ctx.draftId();
      const names = typeof flags.names === 'string' ? flags.names.split(',').map((x) => x.trim()) : null;
      if (names && names.length !== files.length) throw makeError(`--names gives ${names.length} names for ${files.length} files.`);
      const kept = [];
      for (const [i, f] of files.entries()) {
        const name = partName(names ? names[i] : files.length === 1 && typeof flags.name === 'string' ? flags.name : basename(f).replace(/@1\.5x/, ''));
        const why = partRefusal(name);
        if (why) throw makeError(`${basename(f)}: ${why}`, { code: 'maps_art_bad_name' });
        const file2 = readFileSync(f);
        if (file2.length > maxUploadBytes()) throw makeError(`${basename(f)} is ${(file2.length / 1048576).toFixed(1)} MB; at most ${(maxUploadBytes() / 1048576).toFixed(1)} MB a piece. Save it smaller, or as WebP.`, { code: 'builder_too_large', status: 413 });
        const sibling = f.replace(/(\.[a-z0-9]+)$/i, '@1.5x$1');
        const three = files.length === 1 && typeof flags.file3 === 'string' ? flags.file3 : sibling !== f && existsSync(sibling) ? sibling : null;
        const body = mapsArtBody({ name, file2, file3: three ? readFileSync(three) : null, tool: flags.tool, prompt: flags.prompt, inputs: flags.inputs, role: flags.role });
        const { data } = await client.call('POST', `/drafts/${enc(id)}/art`, { body });
        kept.push({ name: data.name, data });
      }
      // Each answer's asset.set puts the piece in the map's assets{}; ops places it.
      const r = await ctx.target().write((zone) => {
        const ops = kept.filter((k) => k.data.op && JSON.stringify(zone.assets?.[k.name] || null) !== JSON.stringify(k.data.asset)).map((k) => k.data.op);
        if (!ops.length) throw makeError('already in the map', { code: 'maps_nothing' });
        return ops;
      }, `art ${kept.map((k) => k.name).join(', ')}`).catch(async (e) => {
        if (e.code !== 'maps_nothing') throw e;
        const { rev } = await ctx.target().zone();
        return { rev, changed: [] };
      });
      const report = kept.map((k) => ({ name: k.name, sha256: k.data.asset?.sha256, w: k.data.asset?.w, h: k.data.asset?.h, warnings: (k.data.report?.findings || []).filter((x) => x.severity === 'warn').map((x) => x.code || x.message), usage: k.data.usage || null }));
      return ctx.wrote(r, { assets: report }, `${kept.length === 1 ? `${kept[0].name} kept` : `${kept.length} pieces kept: ${kept.map((k) => k.name).join(', ')}`}. Place it: place --street <k> --sprite ${kept[0].name} --x --y`);
    }

    case 'validate': {
      const id = ctx.draftId();
      const rules = flags.rule ? String(flags.rule).split(',').map((r) => r.trim().replace(/\*$/, '')) : null;
      let report = null;
      let context = null;
      let where = 'site';
      try {
        const { data } = await client.call('POST', `/drafts/${enc(id)}/validate`, { body: rules ? { rules } : {} });
        report = data;
      } catch (e) {
        // 501 maps_validate_local: the site hands back what the validator needs that the map does not hold.
        if (e.code === 'maps_validate_local') context = e.data?.context || null;
        else if (![404, 501, 503].includes(e.status) || e.code === 'maps_not_found') throw e;
      }
      if (!report) {
        where = 'local';
        const [{ validateZone }, { loadValidatorContext }] = await Promise.all([import('../../public/js/builder/validate.js?v=fad8f4af'), import('./validator-context.mjs')]);
        const { zone, rev } = await ctx.target().zone();
        let extra;
        if (context) {
          extra = { profile: 'community', ...(context.owner ? { owner: Number(context.owner) } : {}), ...(context.basedOn ? { basedOn: context.basedOn } : {}), ownLabels: Array.isArray(context.ownLabels) ? context.ownLabels : [], ...(context.artUsage ? { artUsage: context.artUsage } : {}) };
        } else {
          const { data: list } = await client.call('GET', '/drafts');
          extra = communityValidation({ drafts: list.drafts || [], id });
        }
        report = validateZone(zone, { ...loadValidatorContext(), ...extra, ...(rules ? { rules } : {}) });
        report.rev = rev;
        delete report.reach;
      }
      const c = report.counts;
      const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
      const line = (f) => `${f.severity.padEnd(5)} ${f.rule} ${f.at}  ${f.message}${f.fix ? `\n        ${f.fix}` : ''}`;
      const text = [`rev ${report.rev} (checked ${where === 'local' ? 'here, with the community profile' : 'by the site'}): ${plural(c.fatal, 'fatal')}, ${plural(c.error, 'error')}, ${plural(c.warn, 'warning')}, ${plural(c.info, 'note')}`, ...report.findings.map(line)].join('\n');
      return { out: { ok: report.ok, rev: report.rev, counts: c, findings: report.findings, checkedBy: where }, text, exit: report.ok ? 0 : 1 };
    }

    case 'render': {
      // Drawn here from the pulled map: cli.mjs renders file:<zone> with the map's own art from --art.
      const id = ctx.draftId();
      const { zone } = await ctx.target().zone();
      const dir = mkdtempSync(join(tmpdir(), 'maps-render-'));
      const file = join(dir, `${id}.zone.json`);
      writeFileSync(file, JSON.stringify(zone));
      flags.file = file;
      ctx.cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
      return null;
    }

    case 'play': {
      const id = ctx.draftId();
      let { data } = await client.call('GET', `/drafts/${enc(id)}/play`);
      // Once the map has versions its address plays the main one; the CLI is working on the draft.
      const kept = (data?.draft?.versions || []).length > 0;
      if (kept) ({ data } = await client.call('GET', `/drafts/${enc(id)}/play?v=draft`));
      const keys = Object.keys(data?.keys || {});
      const street = typeof flags.street === 'string' ? flags.street : keys[0] || '';
      if (!street) throw makeError('This map has no streets yet: street add --key k --label L --template meadow.', { code: 'maps_no_streets' });
      if (keys.length && !keys.includes(street)) throw makeError(`This map has no street "${street}". Its streets: ${keys.join(', ')}.`, { code: 'builder_not_found' });
      const url = mapsPlayLink(ctx.site, id, street, { kept });
      return { out: { url, streets: keys, art: Object.keys(data?.art || {}).length }, text: url, exit: 0 };
    }

    default:
      return null;
  }
}
