/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Progress kept on this device: settings, lessons, per-key stats, history,
// practice time per day. Export and import as JSON. Nothing is uploaded.
import { LAYOUTS } from "./layouts.js";

export const STORAGE_KEY = "keystride.progress";
export const FORMAT = "keystride-progress";
export const MAX_HISTORY = 1000;

/** @typedef {import("./session.js").KeyStat} KeyStat */
/** @typedef {{ layout: string, stopOnError: boolean, usePositions: boolean, dailyGoal: number, showKeyboard: boolean }} Settings */
/** @typedef {{ attempts: number, passed: boolean, bestWpm: number, bestAccuracy: number }} LessonRecord */
/** @typedef {{ t: string, mode: string, lesson?: string, layout: string, wpm: number, accuracy: number, errors: number, ms: number, chars: number }} HistoryEntry */
/**
 * @typedef {object} Progress
 * @property {string} format
 * @property {number} version
 * @property {Settings} settings
 * @property {Record<string, LessonRecord>} lessons  key: "layout:lessonId"
 * @property {Record<string, KeyStat>} keys          key: character
 * @property {HistoryEntry[]} history
 * @property {Record<string, number>} days           key: YYYY-MM-DD, value: ms practised
 */

/** @returns {Progress} */
export function emptyProgress() {
  return {
    format: FORMAT,
    version: 1,
    settings: { layout: "qwerty", stopOnError: false, usePositions: false, dailyGoal: 10, showKeyboard: true },
    lessons: {},
    keys: {},
    history: [],
    days: {},
  };
}

/** Local calendar date as YYYY-MM-DD. @param {Date} d */
export function dayKey(d) {
  const p = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** @param {unknown} v @param {number} lo @param {number} hi @param {number} dflt */
function num(v, lo, hi, dflt) {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
}

/** @param {unknown} v @returns {v is Record<string, any>} */
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Check and clean progress data from storage or a file. Unknown fields are
 * dropped and numbers are clamped.
 * @param {unknown} data
 * @returns {Progress}
 */
export function sanitize(data) {
  if (!isObj(data) || data.format !== FORMAT) throw new Error("This isn't a Keystride progress file.");
  const p = emptyProgress();
  const s = isObj(data.settings) ? data.settings : {};
  p.settings = {
    layout: typeof s.layout === "string" && s.layout in LAYOUTS ? s.layout : "qwerty",
    stopOnError: s.stopOnError === true,
    usePositions: s.usePositions === true,
    dailyGoal: Math.round(num(s.dailyGoal, 1, 240, 10)),
    showKeyboard: s.showKeyboard !== false,
  };
  if (isObj(data.lessons)) {
    for (const [k, v] of Object.entries(data.lessons)) {
      if (!isObj(v) || !/^[a-z]+:[a-z0-9-]+$/.test(k)) continue;
      p.lessons[k] = {
        attempts: Math.round(num(v.attempts, 0, 1e9, 0)),
        passed: v.passed === true,
        bestWpm: num(v.bestWpm, 0, 1000, 0),
        bestAccuracy: num(v.bestAccuracy, 0, 100, 0),
      };
    }
  }
  if (isObj(data.keys)) {
    for (const [ch, v] of Object.entries(data.keys)) {
      if (!isObj(v) || [...ch].length !== 1) continue;
      p.keys[ch] = {
        hits: Math.round(num(v.hits, 0, 1e9, 0)),
        misses: Math.round(num(v.misses, 0, 1e9, 0)),
        ms: num(v.ms, 0, 1e12, 0),
        timed: Math.round(num(v.timed, 0, 1e9, 0)),
      };
    }
  }
  if (Array.isArray(data.history)) {
    for (const h of data.history.slice(-MAX_HISTORY)) {
      if (!isObj(h) || typeof h.t !== "string" || Number.isNaN(Date.parse(h.t))) continue;
      /** @type {HistoryEntry} */
      const e = {
        t: new Date(h.t).toISOString(),
        mode: ["lesson", "test", "weak"].includes(h.mode) ? h.mode : "lesson",
        layout: typeof h.layout === "string" && h.layout in LAYOUTS ? h.layout : "qwerty",
        wpm: num(h.wpm, 0, 1000, 0),
        accuracy: num(h.accuracy, 0, 100, 0),
        errors: Math.round(num(h.errors, 0, 1e9, 0)),
        ms: num(h.ms, 0, 1e9, 0),
        chars: Math.round(num(h.chars, 0, 1e9, 0)),
      };
      if (typeof h.lesson === "string" && /^[a-z0-9-]+$/.test(h.lesson)) e.lesson = h.lesson;
      p.history.push(e);
    }
  }
  if (isObj(data.days)) {
    for (const [k, v] of Object.entries(data.days)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) p.days[k] = num(v, 0, 864e5, 0);
    }
  }
  return p;
}

/** @param {Pick<Storage, "getItem">} storage @returns {Progress} */
export function loadProgress(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/** @param {Pick<Storage, "setItem">} storage @param {Progress} p */
export function saveProgress(storage, p) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/**
 * @typedef {object} Result
 * @property {"lesson" | "test" | "weak"} mode
 * @property {string} [lesson]
 * @property {string} layout
 * @property {number} wpm
 * @property {number} accuracy
 * @property {number} errors
 * @property {number} ms
 * @property {number} chars
 * @property {Record<string, KeyStat>} keys
 * @property {boolean} [passed]
 */

/**
 * Add a finished session. Returns the same object, changed.
 * @param {Progress} p @param {Result} r @param {Date} now
 */
export function recordResult(p, r, now) {
  const round1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
  /** @type {HistoryEntry} */
  const entry = {
    t: now.toISOString(), mode: r.mode, layout: r.layout,
    wpm: round1(r.wpm), accuracy: round1(r.accuracy), errors: r.errors, ms: Math.round(r.ms), chars: r.chars,
  };
  if (r.lesson) entry.lesson = r.lesson;
  p.history.push(entry);
  if (p.history.length > MAX_HISTORY) p.history.splice(0, p.history.length - MAX_HISTORY);
  for (const [ch, k] of Object.entries(r.keys)) {
    const t = (p.keys[ch] ??= { hits: 0, misses: 0, ms: 0, timed: 0 });
    t.hits += k.hits;
    t.misses += k.misses;
    t.ms += k.ms;
    t.timed += k.timed;
  }
  const day = dayKey(now);
  p.days[day] = Math.min(864e5, (p.days[day] ?? 0) + Math.max(0, r.ms));
  if (r.mode === "lesson" && r.lesson) {
    const key = `${r.layout}:${r.lesson}`;
    const l = (p.lessons[key] ??= { attempts: 0, passed: false, bestWpm: 0, bestAccuracy: 0 });
    l.attempts++;
    l.passed = l.passed || r.passed === true;
    l.bestWpm = Math.max(l.bestWpm, entry.wpm);
    l.bestAccuracy = Math.max(l.bestAccuracy, entry.accuracy);
  }
  return p;
}

/** Days in a row, up to today, where the daily goal was met. Today not met yet doesn't break it. @param {Progress} p @param {Date} today */
export function streak(p, today) {
  const goal = p.settings.dailyGoal * 60000;
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if ((p.days[dayKey(d)] ?? 0) < goal) d.setDate(d.getDate() - 1);
  let n = 0;
  while ((p.days[dayKey(d)] ?? 0) >= goal) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Practice time today, in ms. @param {Progress} p @param {Date} today */
export function todayMs(p, today) {
  return p.days[dayKey(today)] ?? 0;
}

/** @param {Progress} p @param {Date} [now] */
export function exportProgress(p, now = new Date()) {
  return JSON.stringify({ ...p, exportedAt: now.toISOString() }, null, 2);
}

/** @param {string} text @returns {Progress} */
export function importProgress(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  return sanitize(data);
}
