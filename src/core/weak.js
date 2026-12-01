/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Find the keys that need practice: often wrong, or slow compared with your
// other keys.

/** @typedef {import("./session.js").KeyStat} KeyStat */

/** Keys need at least this many tries before they're judged. */
export const MIN_SAMPLES = 8;

/** @param {number[]} xs */
function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * A score per key: error rate counts most, then how much slower the key is
 * than your median key.
 * @param {Record<string, KeyStat>} keys
 * @param {{ minSamples?: number, allowed?: Set<string> }} [opts]
 */
export function keyScores(keys, { minSamples = MIN_SAMPLES, allowed } = {}) {
  const rows = Object.entries(keys)
    .filter(([ch, k]) => ch !== " " && k.hits + k.misses >= minSamples && (!allowed || allowed.has(ch)))
    .map(([ch, k]) => ({
      char: ch,
      samples: k.hits + k.misses,
      errorRate: k.misses / (k.hits + k.misses),
      avgMs: k.timed ? k.ms / k.timed : null,
    }));
  const mid = median(rows.flatMap((r) => (r.avgMs === null ? [] : [r.avgMs])));
  return rows
    .map((r) => {
      const slowness = mid > 0 && r.avgMs !== null ? Math.max(0, r.avgMs / mid - 1) : 0;
      return { ...r, slowness, score: r.errorRate * 3 + slowness };
    })
    .sort((a, b) => b.score - a.score || a.char.localeCompare(b.char));
}

/**
 * The weakest keys, worst first. Keys that are fine (score under 0.05) are left out.
 * @param {Record<string, KeyStat>} keys
 * @param {{ count?: number, minSamples?: number, allowed?: Set<string> }} [opts]
 * @returns {string[]}
 */
export function weakKeys(keys, { count = 5, minSamples = MIN_SAMPLES, allowed } = {}) {
  return keyScores(keys, { minSamples, allowed })
    .filter((r) => r.score >= 0.05)
    .slice(0, count)
    .map((r) => r.char);
}
