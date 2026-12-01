/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUTS } from "../../src/core/layouts.js";
import { LESSONS, lessonKeys, lessonTitle } from "../../src/core/lessons.js";
import { generateText, lessonText, rng } from "../../src/core/textgen.js";
import { WORDS } from "../../src/core/words.js";

test("lesson text uses only keys learned so far, on every layout, lesson and seed", () => {
  for (const layout of Object.keys(LAYOUTS)) {
    for (let i = 0; i < LESSONS.length; i++) {
      const { allowed } = lessonKeys(layout, i);
      for (let seed = 1; seed <= 25; seed++) {
        const text = lessonText(layout, i, { rand: rng(seed * 7919 + i) });
        assert.ok(text.length >= 100, `${layout} ${i} too short`);
        for (const ch of text) assert.ok(allowed.has(ch), `${layout} lesson ${i + 1}: "${ch}" not allowed in ${JSON.stringify(text)}`);
        assert.ok(!text.startsWith(" ") && !text.endsWith(" ") && !text.includes("  "), `${layout} ${i} spacing`);
      }
    }
  }
});

test("the first QWERTY lesson is only f, j and space", () => {
  const { allowed, focus } = lessonKeys("qwerty", 0);
  assert.deepEqual([...allowed].sort(), [" ", "f", "j"]);
  assert.deepEqual(focus.sort(), ["f", "j"]);
  assert.match(lessonText("qwerty", 0, { rand: rng(1) }), /^[fj ]+$/);
});

test("a lesson practises its new keys", () => {
  for (const layout of Object.keys(LAYOUTS)) {
    for (let i = 0; i < LESSONS.length; i++) {
      const { focus } = lessonKeys(layout, i);
      const text = lessonText(layout, i, { rand: rng(42 + i), length: 400 });
      for (const ch of focus) {
        assert.ok(text.includes(ch), `${layout} lesson ${i + 1} lacks "${ch}"`);
      }
    }
  }
});

test("keys come in order: home row, top, bottom, capitals, numbers, punctuation", () => {
  const all = lessonKeys("qwerty", LESSONS.length - 1).allowed;
  for (const ch of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789,./;'-?!:\"()") assert.ok(all.has(ch), ch);
  assert.ok(!lessonKeys("qwerty", 5).allowed.has("e"));
  assert.ok(lessonKeys("qwerty", 7).allowed.has("e"));
  assert.ok(!lessonKeys("qwerty", 17).allowed.has("A"));
  assert.ok(lessonKeys("qwerty", 18).allowed.has("A"));
  assert.ok(!lessonKeys("qwerty", 18).allowed.has("1"));
});

test("titles name the keys for the layout", () => {
  assert.equal(lessonTitle("qwerty", 0), "Home row: F J");
  assert.equal(lessonTitle("dvorak", 0), "Home row: U H");
  assert.equal(lessonTitle("colemak", 0), "Home row: T N");
  assert.equal(lessonTitle("qwerty", 5), "Home row review");
});

test("real words appear once there are enough letters", () => {
  const text = lessonText("qwerty", 5, { rand: rng(3), length: 600 });
  const words = new Set(WORDS);
  assert.ok(text.split(" ").some((w) => words.has(w) && w.length > 2), text);
});

test("the word list is lower-case letters only, with no duplicates", () => {
  for (const w of WORDS) assert.match(w, /^[a-z]+$/);
  assert.equal(new Set(WORDS).size, WORDS.length);
});

test("generation is repeatable with a seed, and stresses the focus keys", () => {
  const allowed = new Set(" asdfjkl;eiru".split(""));
  const a = generateText({ allowed, focus: ["e"], rand: rng(9) });
  const b = generateText({ allowed, focus: ["e"], rand: rng(9) });
  assert.equal(a, b);
  /** @param {string} s @param {string} c */
  const count = (s, c) => [...s].filter((x) => x === c).length;
  const long = generateText({ allowed, focus: ["e"], rand: rng(9), length: 2000 });
  assert.ok(count(long, "e") > count(long, "j"), "focus key appears more often");
});

test("rng gives numbers in [0, 1)", () => {
  const r = rng(123);
  for (let i = 0; i < 1000; i++) {
    const x = r();
    assert.ok(x >= 0 && x < 1);
  }
});
