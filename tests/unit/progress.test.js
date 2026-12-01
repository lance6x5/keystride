/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY, dayKey, emptyProgress, exportProgress, importProgress, loadProgress, recordResult, saveProgress, streak, todayMs,
} from "../../src/core/progress.js";

/** @param {object} [over] @returns {any} */
const result = (over = {}) => ({
  mode: "lesson", lesson: "home-1", layout: "qwerty", wpm: 31.26, accuracy: 97.54, errors: 2, ms: 60000, chars: 160,
  keys: { f: { hits: 40, misses: 1, ms: 8000, timed: 39 }, J: { hits: 3, misses: 0, ms: 600, timed: 3 } }, passed: true, ...over,
});

class MemoryStorage {
  constructor() { /** @type {Map<string, string>} */ this.data = new Map(); }
  /** @param {string} k */
  getItem(k) { return this.data.get(k) ?? null; }
  /** @param {string} k @param {string} v */
  setItem(k, v) { this.data.set(k, String(v)); }
}

test("recording a lesson updates history, keys, lessons and today's time", () => {
  const p = emptyProgress();
  const now = new Date(2026, 10, 30, 9, 0);
  recordResult(p, result(), now);
  recordResult(p, result({ wpm: 20, passed: false }), now);
  assert.equal(p.history.length, 2);
  assert.equal(p.history[0].wpm, 31.3);
  assert.deepEqual(p.keys.f, { hits: 80, misses: 2, ms: 16000, timed: 78 });
  assert.deepEqual(p.lessons["qwerty:home-1"], { attempts: 2, passed: true, bestWpm: 31.3, bestAccuracy: 97.5 });
  assert.equal(todayMs(p, now), 120000);
});

test("export then import gives the same progress", () => {
  const p = emptyProgress();
  p.settings = { layout: "dvorak", stopOnError: true, usePositions: true, dailyGoal: 15, showKeyboard: false };
  recordResult(p, result(), new Date(2026, 10, 29, 20, 0));
  recordResult(p, result({ mode: "test", lesson: undefined, wpm: 44 }), new Date(2026, 10, 30, 8, 0));
  const text = exportProgress(p);
  assert.match(text, /"exportedAt"/);
  assert.deepEqual(importProgress(text), p);
});

test("import rejects other files and cleans bad values", () => {
  assert.throws(() => importProgress("not json"), /valid JSON/);
  assert.throws(() => importProgress(JSON.stringify({ hello: 1 })), /Keystride progress/);
  const p = importProgress(JSON.stringify({
    format: "keystride-progress",
    settings: { layout: "klingon", dailyGoal: 9999 },
    keys: { ab: { hits: 1 }, a: { hits: -5, misses: "x" } },
    history: [{ t: "nope" }, { t: "2026-11-30T10:00:00.000Z", wpm: 1e9, accuracy: 140, mode: "evil" }],
    lessons: { "bad key": {}, "qwerty:home-1": { passed: true, attempts: 1 } },
    days: { "2026-11-30": 1000, x: 5 },
  }));
  assert.equal(p.settings.layout, "qwerty");
  assert.equal(p.settings.dailyGoal, 240);
  assert.deepEqual(Object.keys(p.keys), ["a"]);
  assert.equal(p.keys.a.hits, 0);
  assert.equal(p.history.length, 1);
  assert.equal(p.history[0].wpm, 1000);
  assert.equal(p.history[0].accuracy, 100);
  assert.equal(p.history[0].mode, "lesson");
  assert.deepEqual(Object.keys(p.lessons), ["qwerty:home-1"]);
  assert.deepEqual(p.days, { "2026-11-30": 1000 });
});

test("load and save through storage; broken storage gives fresh progress", () => {
  const s = new MemoryStorage();
  assert.deepEqual(loadProgress(s), emptyProgress());
  const p = emptyProgress();
  recordResult(p, result(), new Date(2026, 10, 30));
  assert.ok(saveProgress(s, p));
  assert.deepEqual(loadProgress(s), p);
  s.setItem(STORAGE_KEY, "{broken");
  assert.deepEqual(loadProgress(s), emptyProgress());
  assert.equal(saveProgress({ setItem() { throw new Error("full"); } }, p), false);
});

test("streak counts days in a row with the goal met; today not met yet doesn't break it", () => {
  const p = emptyProgress();
  p.settings.dailyGoal = 5;
  const today = new Date(2026, 10, 30, 12);
  /** @param {number} n */
  const day = (n) => dayKey(new Date(2026, 10, 30 - n));
  p.days[day(1)] = 5 * 60000;
  p.days[day(2)] = 6 * 60000;
  p.days[day(3)] = 1 * 60000; // goal missed
  p.days[day(4)] = 9 * 60000;
  assert.equal(streak(p, today), 2);
  p.days[day(0)] = 5 * 60000;
  assert.equal(streak(p, today), 3);
  assert.equal(streak(emptyProgress(), today), 0);
});

test("day keys use the local date", () => {
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});
