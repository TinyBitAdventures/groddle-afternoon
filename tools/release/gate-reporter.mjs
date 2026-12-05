/**
 * node:test reporter for tools/release/gate.mjs: one JSON line per finished test or suite
 * ({ file, name, nesting, type, ok, skip, todo, ms, error }), so the gate can count and name failures
 * by file. Used with --test-reporter=<this> --test-reporter-destination=<file>.
 */
export default async function* gateReporter(source) {
  for await (const ev of source) {
    if (ev.type !== 'test:pass' && ev.type !== 'test:fail') continue;
    const d = ev.data;
    const err = d.details?.error;
    yield `${JSON.stringify({
      file: d.file || null,
      name: d.name,
      nesting: d.nesting,
      type: d.details?.type || 'test',
      ok: ev.type === 'test:pass',
      skip: d.skip !== undefined && d.skip !== false,
      todo: d.todo !== undefined && d.todo !== false,
      ms: Math.round(d.details?.duration_ms || 0),
      error: err ? String(err.cause?.message || err.message || err).split('\n').slice(0, 4).join('\n').slice(0, 600) : undefined,
    })}\n`;
  }
}
