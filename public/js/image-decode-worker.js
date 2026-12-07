/**
 * #1045 (R59e): pictures decoded in a worker. Firefox decodes createImageBitmap(blob) on the thread
 * that asks (a synchronous decode on the main thread: Hechey Track's street-spirit sheets, 2000x6000,
 * held a 130 to 180 ms frame each as they arrived), so js/textures.js asks this worker instead: it
 * fetches the file, decodes it to an ImageBitmap here and hands the bitmap back without a copy
 * (transferred). Chrome decodes off the main thread either way.
 *
 * Main side (js/textures.js):
 *   const { DECODE_WORKER_URL } = await import('./image-decode-worker.js');   // keyed, so the URL is too
 *   const w = new Worker(DECODE_WORKER_URL, { type: 'module' });
 *   w.postMessage({ id, url, opts });   // url absolute; opts: createImageBitmap's (resize, premultiplyAlpha)
 *   // answer: { id, bitmap } or { id, error, status } (status: the HTTP status of a failed fetch, or 0)
 * Imported on the page it does nothing.
 */
export const DECODE_WORKER_URL = import.meta.url;

/** The worker's answer to one request (exported for tests): { id, bitmap } or { id, error, status }. */
export async function decodeRequest({ id, url, opts } = {}, { fetchFn = globalThis.fetch, bitmapFn = globalThis.createImageBitmap } = {}) {
  try {
    const res = await fetchFn(url, { credentials: 'same-origin' });
    if (!res.ok) return { id, error: `could not load ${url} (${res.status})`, status: res.status || 0 };
    const blob = await res.blob();
    const bitmap = await bitmapFn(blob, { premultiplyAlpha: 'premultiply', ...(opts || {}) });
    return { id, bitmap };
  } catch (err) {
    return { id, error: String(err?.message || err), status: 0, decode: true };
  }
}

const inWorker = typeof globalThis.WorkerGlobalScope !== 'undefined' && globalThis instanceof globalThis.WorkerGlobalScope;
if (inWorker) {
  globalThis.onmessage = async (event) => {
    const answer = await decodeRequest(event.data);
    if (answer.bitmap) globalThis.postMessage(answer, [answer.bitmap]);
    else globalThis.postMessage(answer);
  };
}
