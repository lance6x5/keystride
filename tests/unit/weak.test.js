/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyScores, weakKeys } from "../../src/core/weak.js";

/** @param {number} hits @param {number} misses @param {number} avgMs */
const k = (hits, misses, avgMs) => ({ hits, misses, ms: avgMs * hits, timed: hits });

test("the most error-prone keys come first", () => {
  const keys = { a: k(50, 0, 200), s: k(40, 10, 200), d: k(45, 5, 200), f: k(50, 0, 200) };
  assert.deepEqual(weakKeys(keys), ["s", "d"]);
});

test("slow keys count as weak too", () => {
  const keys = { a: k(50, 0, 200), s: k(50, 0, 200), d: k(50, 0, 200), q: k(50, 0, 500) };
  assert.deepEqual(weakKeys(keys), ["q"]);
  const q = keyScores(keys).find((r) => r.char === "q");
  assert.ok(q && Math.abs(q.slowness - 1.5) < 1e-9);
});

test("keys with too few tries, and the space bar, are left out", () => {
  const keys = { z: k(1, 3, 900), " ": k(10, 40, 900), a: k(20, 0, 200) };
  assert.deepEqual(weakKeys(keys), []);
});

test("count and allowed limit the result", () => {
  const keys = { a: k(10, 10, 200), b: k(12, 8, 200), c: k(14, 6, 200), d: k(16, 4, 200), e: k(18, 2, 200), f: k(19, 1, 200) };
  assert.deepEqual(weakKeys(keys, { count: 3 }), ["a", "b", "c"]);
  assert.deepEqual(weakKeys(keys, { allowed: new Set(["c", "f"]) }), ["c", "f"]);
});

test("no stats, no weak keys", () => {
  assert.deepEqual(weakKeys({}), []);
});
