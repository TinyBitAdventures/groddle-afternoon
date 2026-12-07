/**
 * #1045 (R59e): a least-recently-used cache with a byte budget. js/textures.js keeps the rasterised
 * SVG decos in one (per deco and size), so a street walked into again, or a neighbour drawing the
 * same deco at the same size, reuses the picture instead of drawing the SVG again on the main
 * thread (Firefox: 80 to 450 ms frames on each street change on an older AMD PC).
 *
 * get() marks an entry as just used; set() adds or replaces one and drops the least recently used
 * entries until the total fits `budget` (an entry bigger than the whole budget is not kept).
 * `onEvict(value, key)` runs for each entry dropped (not for one replaced by set with the same value).
 */
export function createByteLru({ budget = 64 * 1024 * 1024, onEvict = null } = {}) {
  /** @type {Map<string, { value: any, bytes: number }>} insertion order = least recent first */
  const map = new Map();
  let bytes = 0;
  const stats = { hits: 0, misses: 0, evictions: 0 };

  const drop = (key, row) => {
    map.delete(key);
    bytes -= row.bytes;
    stats.evictions += 1;
    try {
      onEvict?.(row.value, key);
    } catch {
      // An eviction hook never breaks the cache.
    }
  };

  return {
    get(key) {
      const row = map.get(key);
      if (!row) {
        stats.misses += 1;
        return undefined;
      }
      map.delete(key);
      map.set(key, row);
      stats.hits += 1;
      return row.value;
    },
    has(key) {
      return map.has(key);
    },
    set(key, value, size) {
      const n = Math.max(0, Number(size) || 0);
      const old = map.get(key);
      if (old) {
        map.delete(key);
        bytes -= old.bytes;
      }
      if (n > budget) return false;
      map.set(key, { value, bytes: n });
      bytes += n;
      for (const [k, row] of map) {
        if (bytes <= budget) break;
        if (k === key) continue;
        drop(k, row);
      }
      return true;
    },
    delete(key) {
      const row = map.get(key);
      if (!row) return false;
      map.delete(key);
      bytes -= row.bytes;
      return true;
    },
    clear() {
      map.clear();
      bytes = 0;
    },
    get size() {
      return map.size;
    },
    get bytes() {
      return bytes;
    },
    budget,
    keys() {
      return [...map.keys()];
    },
    stats() {
      return { entries: map.size, mb: +(bytes / 1048576).toFixed(1), budgetMB: +(budget / 1048576).toFixed(1), ...stats };
    },
  };
}
