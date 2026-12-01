/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Lessons introduce physical keys a few at a time, so the same course works
// on every layout: the characters come from the layout.
import { charForCode, ROWS } from "./layouts.js";

/**
 * @typedef {object} Lesson
 * @property {string} id
 * @property {string} group   shown before the keys, e.g. "Home row"
 * @property {string[]} codes new physical keys (unshifted characters)
 * @property {string[]} [shifted] keys whose shifted character is new
 * @property {boolean} [capitals] this lesson adds capital letters
 * @property {string} [review] a review of every key in this group
 */

/** @type {Lesson[]} */
export const LESSONS = [
  { id: "home-1", group: "Home row", codes: ["KeyF", "KeyJ"] },
  { id: "home-2", group: "Home row", codes: ["KeyD", "KeyK"] },
  { id: "home-3", group: "Home row", codes: ["KeyS", "KeyL"] },
  { id: "home-4", group: "Home row", codes: ["KeyA", "Semicolon"] },
  { id: "home-5", group: "Home row", codes: ["KeyG", "KeyH"] },
  { id: "home-review", group: "Home row", codes: [], review: "home" },
  { id: "top-1", group: "Top row", codes: ["KeyR", "KeyU"] },
  { id: "top-2", group: "Top row", codes: ["KeyE", "KeyI"] },
  { id: "top-3", group: "Top row", codes: ["KeyW", "KeyO"] },
  { id: "top-4", group: "Top row", codes: ["KeyQ", "KeyP"] },
  { id: "top-5", group: "Top row", codes: ["KeyT", "KeyY"] },
  { id: "top-review", group: "Top row", codes: [], review: "top" },
  { id: "bottom-1", group: "Bottom row", codes: ["KeyV", "KeyM"] },
  { id: "bottom-2", group: "Bottom row", codes: ["KeyC", "Comma"] },
  { id: "bottom-3", group: "Bottom row", codes: ["KeyX", "Period"] },
  { id: "bottom-4", group: "Bottom row", codes: ["KeyZ", "Slash"] },
  { id: "bottom-5", group: "Bottom row", codes: ["KeyB", "KeyN"] },
  { id: "bottom-review", group: "Bottom row", codes: [], review: "bottom" },
  { id: "caps", group: "Capitals with Shift", codes: ["ShiftLeft", "ShiftRight"], capitals: true },
  { id: "num-1", group: "Numbers", codes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"] },
  { id: "num-2", group: "Numbers", codes: ["Digit6", "Digit7", "Digit8", "Digit9", "Digit0"] },
  { id: "punct-1", group: "Punctuation", codes: ["Quote", "Minus"], shifted: ["Quote", "Digit1", "Slash", "Semicolon"] },
  { id: "punct-2", group: "Symbols", codes: ["BracketLeft", "BracketRight", "Equal"], shifted: ["Digit9", "Digit0", "Digit2", "Digit3", "Digit4", "Digit7"] },
  { id: "all-review", group: "Everything", codes: [], review: "all" },
];

/** Physical keys of each review group. */
const REVIEW_ROWS = /** @type {Record<string, string[]>} */ ({
  home: ROWS[2],
  top: ROWS[1],
  bottom: ROWS[3],
});

const NON_TYPING = new Set(["ShiftLeft", "ShiftRight", "Backspace", "Tab", "CapsLock", "Enter", "Space"]);

/** @param {string} ch */
export const isLetter = (ch) => ch.toLowerCase() !== ch.toUpperCase();

/**
 * Characters allowed in a lesson (everything learned up to and including it)
 * and the lesson's own new characters.
 * @param {string} layoutId @param {number} index
 * @returns {{ allowed: Set<string>, focus: string[] }}
 */
export function lessonKeys(layoutId, index) {
  const last = Math.max(0, Math.min(index, LESSONS.length - 1));
  /** @type {Set<string>} */
  const allowed = new Set([" "]);
  /** @type {string[]} */
  const learnedCodes = [];
  let capitals = false;
  /** @type {Set<string>} */
  let focus = new Set();
  for (let i = 0; i <= last; i++) {
    const lesson = LESSONS[i];
    /** @type {Set<string>} */
    const fresh = new Set();
    for (const code of lesson.codes) {
      if (NON_TYPING.has(code)) continue;
      learnedCodes.push(code);
      const ch = charForCode(layoutId, code, false);
      if (ch) { allowed.add(ch); fresh.add(ch); }
    }
    for (const code of lesson.shifted ?? []) {
      const ch = charForCode(layoutId, code, true);
      if (ch) { allowed.add(ch); fresh.add(ch); }
    }
    if (lesson.capitals) capitals = true;
    if (capitals) {
      for (const code of learnedCodes) {
        const plain = charForCode(layoutId, code, false);
        const shifted = charForCode(layoutId, code, true);
        if (plain && shifted && isLetter(plain)) {
          allowed.add(shifted);
          if (lesson.capitals) fresh.add(shifted);
        }
      }
    }
    if (lesson.review) {
      const codes = lesson.review === "all" ? learnedCodes : REVIEW_ROWS[lesson.review].filter((c) => learnedCodes.includes(c));
      for (const code of codes) {
        const ch = charForCode(layoutId, code, false);
        if (ch) fresh.add(ch);
      }
      if (lesson.review === "all") focus = new Set();
      else focus = fresh;
    } else {
      focus = fresh;
    }
  }
  return { allowed, focus: [...focus] };
}

/**
 * A lesson's title on a layout, e.g. "Home row: F J".
 * @param {string} layoutId @param {number} index
 */
export function lessonTitle(layoutId, index) {
  const lesson = LESSONS[index];
  if (lesson.review) return `${lesson.group} review`;
  if (lesson.capitals) return "Capital letters with Shift";
  const { focus } = lessonKeys(layoutId, index);
  return `${lesson.group}: ${focus.map((c) => (isLetter(c) ? c.toUpperCase() : c)).join(" ")}`;
}

/**
 * Characters learned once lessons before `nextIndex` are done, including the
 * lesson in progress.
 * @param {string} layoutId @param {number} nextIndex
 */
export function learnedKeys(layoutId, nextIndex) {
  return lessonKeys(layoutId, nextIndex).allowed;
}

/** A lesson is passed at this accuracy and speed. */
export const PASS = { accuracy: 94, wpm: 10 };

/** @param {{ wpm: number, accuracy: number }} r */
export function passes(r) {
  return r.accuracy >= PASS.accuracy && r.wpm >= PASS.wpm;
}
