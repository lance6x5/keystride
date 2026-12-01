/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { accuracy, backspace, createSession, extend, finish, stats, typeChar, wpm } from "../../src/core/session.js";

test("wpm counts 5 characters as a word", () => {
  assert.equal(wpm(50, 60000), 10);
  assert.equal(wpm(25, 30000), 10);
  assert.equal(wpm(300, 120000), 30);
  assert.equal(wpm(0, 60000), 0);
  assert.equal(wpm(10, 0), 0);
});

test("accuracy is a clamped percentage, 100 with nothing typed", () => {
  assert.equal(accuracy(9, 10), 90);
  assert.equal(accuracy(0, 0), 100);
  assert.equal(accuracy(-1, 10), 0);
});

/** @param {import("../../src/core/session.js").Session} s @param {string} text @param {number} t0 @param {number} step */
function typeAll(s, text, t0 = 0, step = 200) {
  let t = t0 - step;
  for (const ch of text) typeChar(s, ch, (t += step));
  return t;
}

test("a perfect run: wpm from correct characters over the time from the first key", () => {
  const s = createSession("asdf jkl;");
  const end = typeAll(s, "asdf jkl;", 0, 250); // 9 keys, 8 gaps of 250 ms
  assert.equal(s.endT, end);
  const st = stats(s, end + 5000);
  assert.equal(st.ms, 2000);
  assert.equal(st.correct, 9);
  assert.equal(st.wpm, wpm(9, 2000));
  assert.equal(st.accuracy, 100);
  assert.equal(st.errors, 0);
});

test("keep going: a mistake moves on, counts as an error, and lowers accuracy", () => {
  const s = createSession("abc");
  typeChar(s, "a", 0);
  assert.equal(typeChar(s, "x", 100), "wrong");
  assert.equal(s.pos, 2);
  typeChar(s, "c", 200);
  const st = stats(s, 200);
  assert.equal(st.errors, 1);
  assert.equal(st.correct, 2);
  assert.ok(Math.abs(st.accuracy - 200 / 3) < 1e-9);
});

test("backspace fixes a mistake; the error still counts and the key stat stays a miss", () => {
  const s = createSession("abc");
  typeChar(s, "a", 0);
  typeChar(s, "x", 100);
  assert.ok(backspace(s, 150));
  assert.equal(s.pos, 1);
  typeChar(s, "b", 300);
  typeChar(s, "c", 400);
  const st = stats(s, 400);
  assert.equal(st.correct, 3);
  assert.equal(st.errors, 1);
  assert.equal(s.keys.b.misses, 1);
  assert.equal(s.keys.b.hits, 0);
  assert.ok(s.missed.has(1));
});

test("stop on error: a wrong key doesn't move on", () => {
  const s = createSession("ab", { stopOnError: true });
  typeChar(s, "a", 0);
  assert.equal(typeChar(s, "q", 100), "wrong");
  assert.equal(s.pos, 1);
  assert.ok(s.wrongNow);
  assert.equal(typeChar(s, "b", 200), "correct");
  assert.equal(s.pos, 2);
  assert.equal(s.endT, 200);
  const st = stats(s, 200);
  assert.equal(st.correct, 2);
  assert.equal(st.errors, 1);
  assert.ok(Math.abs(st.accuracy - 200 / 3) < 1e-9);
});

test("per-key stats: hits, misses and speed from the gap before the key; long pauses aren't timed", () => {
  const s = createSession("aab");
  typeChar(s, "a", 0);
  typeChar(s, "a", 300);
  typeChar(s, "b", 10000);
  assert.deepEqual(s.keys.a, { hits: 2, misses: 0, ms: 300, timed: 1 });
  assert.deepEqual(s.keys.b, { hits: 1, misses: 0, ms: 0, timed: 0 });
});

test("timed tests: elapsed time is capped, and text can be extended", () => {
  const s = createSession("ab");
  typeChar(s, "a", 1000);
  extend(s, "cd");
  assert.equal(s.target, "ab cd");
  finish(s, 1000 + 30000);
  assert.equal(typeChar(s, "b", 40000), "ignored");
  assert.equal(stats(s, 99999, 30000).ms, 30000);
});
