/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Typing maths and the state of one typing session. No DOM here.

/** Words per minute, where a word is 5 characters. @param {number} chars @param {number} ms */
export function wpm(chars, ms) {
  if (!(ms > 0) || !(chars > 0)) return 0;
  return chars / 5 / (ms / 60000);
}

/** Percentage of keystrokes that were right. @param {number} correct @param {number} total */
export function accuracy(correct, total) {
  if (!(total > 0)) return 100;
  return Math.max(0, Math.min(100, (correct / total) * 100));
}

/** Pauses longer than this aren't counted as a key's speed. */
export const MAX_KEY_MS = 3000;

/** @typedef {{ hits: number, misses: number, ms: number, timed: number }} KeyStat */

/**
 * @typedef {object} Session
 * @property {string} target
 * @property {(string | undefined)[]} typed what was typed at each position
 * @property {number} pos
 * @property {boolean} stopOnError
 * @property {number} keystrokes characters typed, right or wrong (not Backspace)
 * @property {number} errors wrong characters typed
 * @property {number | null} startT
 * @property {number | null} lastT
 * @property {number | null} endT
 * @property {boolean} wrongNow the last key was wrong (stop-on-error mode)
 * @property {Set<number>} missed positions that had a mistake at some point
 * @property {Set<number>} scored positions already counted in key stats
 * @property {Record<string, KeyStat>} keys
 */

/**
 * @param {string} target
 * @param {{ stopOnError?: boolean }} [opts]
 * @returns {Session}
 */
export function createSession(target, { stopOnError = false } = {}) {
  return {
    target, typed: [], pos: 0, stopOnError, keystrokes: 0, errors: 0,
    startT: null, lastT: null, endT: null, wrongNow: false,
    missed: new Set(), scored: new Set(), keys: {},
  };
}

/** @param {Session} s */
export const isFinished = (s) => s.endT !== null;

/**
 * Type one character.
 * @param {Session} s @param {string} ch @param {number} t time in ms
 * @returns {"correct" | "wrong" | "ignored"}
 */
export function typeChar(s, ch, t) {
  if (isFinished(s) || s.pos >= s.target.length) return "ignored";
  if (s.startT === null) s.startT = t;
  const expected = s.target[s.pos];
  const right = ch === expected;
  s.keystrokes++;
  if (!right) s.errors++;
  // Each position counts once in the per-key stats: the first try.
  if (!s.scored.has(s.pos)) {
    s.scored.add(s.pos);
    const k = (s.keys[expected] ??= { hits: 0, misses: 0, ms: 0, timed: 0 });
    if (right) {
      k.hits++;
      const gap = s.lastT === null ? null : t - s.lastT;
      if (gap !== null && gap > 0 && gap <= MAX_KEY_MS) {
        k.ms += gap;
        k.timed++;
      }
    } else {
      k.misses++;
    }
  }
  s.lastT = t;
  if (!right) s.missed.add(s.pos);
  if (!right && s.stopOnError) {
    s.wrongNow = true;
    return "wrong";
  }
  s.wrongNow = false;
  s.typed[s.pos] = ch;
  s.pos++;
  if (s.pos >= s.target.length) s.endT = t;
  return right ? "correct" : "wrong";
}

/** @param {Session} s @param {number} t */
export function backspace(s, t) {
  if (isFinished(s)) return false;
  if (s.wrongNow) {
    s.wrongNow = false;
    return true;
  }
  if (s.pos === 0) return false;
  s.pos--;
  s.typed.length = s.pos;
  s.lastT = t;
  return true;
}

/** Add more text (timed tests). @param {Session} s @param {string} more */
export function extend(s, more) {
  if (more) s.target += (s.target ? " " : "") + more;
}

/** Stop the session (time's up). @param {Session} s @param {number} t */
export function finish(s, t) {
  if (s.endT === null) s.endT = t;
}

/** Characters typed right, at positions already passed. @param {Session} s */
export function correctChars(s) {
  let n = 0;
  for (let i = 0; i < s.pos; i++) if (s.typed[i] === s.target[i]) n++;
  return n;
}

/**
 * Live or final numbers.
 * @param {Session} s @param {number} now
 * @param {number} [capMs] a timed test's length: elapsed time never exceeds it
 */
export function stats(s, now, capMs) {
  let ms = s.startT === null ? 0 : (s.endT ?? now) - s.startT;
  if (capMs !== undefined) ms = Math.min(ms, capMs);
  ms = Math.max(0, ms);
  const correct = correctChars(s);
  return {
    ms,
    wpm: wpm(correct, ms),
    rawWpm: wpm(s.pos, ms),
    accuracy: accuracy(s.keystrokes - s.errors, s.keystrokes),
    errors: s.errors,
    chars: s.pos,
    correct,
    progress: s.target.length ? s.pos / s.target.length : 0,
  };
}
