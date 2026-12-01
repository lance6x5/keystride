/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Practice text that uses only allowed characters: real words where enough
// letters are known, pseudo-words that stress the focus keys, and numbers,
// capitals and punctuation once they're learned.
import { WORDS } from "./words.js";
import { isLetter, lessonKeys } from "./lessons.js";

/** A small seeded random number generator (mulberry32). @param {number} seed */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @template T @param {() => number} rand @param {T[]} items @returns {T} */
const pick = (rand, items) => items[Math.floor(rand() * items.length)];

/** @param {string} ch */
const isDigit = (ch) => ch >= "0" && ch <= "9";

const OPENERS = /** @type {Record<string, string>} */ ({ "(": ")", "[": "]", "{": "}", "<": ">" });
const CLOSERS = /** @type {Record<string, string>} */ ({ ")": "(", "]": "[", "}": "{", ">": "<" });
const SUFFIX = new Set([",", ".", ";", ":", "!", "?", "%"]);
const WRAP = new Set(['"', "'", "`", "*", "_"]);
const PREFIX = new Set(["@", "#", "$", "~", "^"]);

/**
 * @typedef {object} TextOptions
 * @property {Set<string>} allowed characters that may appear (space included)
 * @property {string[]} [focus] characters to practise most
 * @property {number} [length] about this many characters
 * @property {() => number} [rand]
 */

/**
 * @param {TextOptions} opts
 * @returns {string}
 */
export function generateText({ allowed, focus = [], length = 160, rand = Math.random }) {
  const ok = (/** @type {string} */ ch) => allowed.has(ch);
  const letters = [...allowed].filter((c) => isLetter(c) && c === c.toLowerCase());
  const digits = [...allowed].filter(isDigit);
  const symbols = [...allowed].filter((c) => c !== " " && !isLetter(c) && !isDigit(c));
  const focusLetters = [...new Set(focus.filter(isLetter).map((c) => c.toLowerCase()))].filter(ok);
  const focusCaps = focus.some((c) => isLetter(c) && c !== c.toLowerCase());
  const focusDigits = focus.filter(isDigit).filter(ok);
  const focusSymbols = focus.filter((c) => c !== " " && !isLetter(c) && !isDigit(c)).filter(ok);
  if (letters.length === 0 && digits.length === 0) return "";

  const letterSet = new Set(letters);
  const pool = WORDS.filter((w) => [...w].every((c) => letterSet.has(c)));
  const focusPool = focusLetters.length ? pool.filter((w) => focusLetters.some((c) => w.includes(c))) : pool;

  const pseudo = () => {
    const n = 2 + Math.floor(rand() * 4);
    let w = "";
    for (let i = 0; i < n; i++) {
      w += focusLetters.length && rand() < 0.5 ? pick(rand, focusLetters) : pick(rand, letters);
    }
    if (focusLetters.length && !focusLetters.some((c) => w.includes(c))) {
      const at = Math.floor(rand() * w.length);
      w = w.slice(0, at) + pick(rand, focusLetters) + w.slice(at + 1);
    }
    return w;
  };

  const word = () => {
    if (letters.length === 0) return number();
    const real = focusPool.length >= 3 ? focusPool : pool;
    const useReal = real.length >= 3 && rand() < (focusLetters.length && focusPool.length < 3 ? 0.3 : 0.65);
    return useReal ? pick(rand, real) : pseudo();
  };

  const number = () => {
    const from = focusDigits.length && rand() < 0.7 ? focusDigits : digits;
    const n = 1 + Math.floor(rand() * 4);
    let s = "";
    for (let i = 0; i < n; i++) s += pick(rand, from);
    return s;
  };

  /** @param {string} w */
  const capitalize = (w) => {
    const up = w[0].toUpperCase();
    return isLetter(w[0]) && ok(up) ? up + w.slice(1) : w;
  };

  // Capitals being practised take turns, so each one comes up.
  const capsQueue = focus.filter((c) => isLetter(c) && c !== c.toLowerCase() && ok(c));
  for (let i = capsQueue.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [capsQueue[i], capsQueue[j]] = [capsQueue[j], capsQueue[i]];
  }
  let capsNext = 0;
  const capitalWord = () => {
    const up = capsQueue[capsNext++ % capsQueue.length];
    const low = up.toLowerCase();
    const starts = pool.filter((w) => w[0] === low);
    const w = starts.length && rand() < 0.7 ? pick(rand, starts) : low + pseudo().slice(1);
    return up + w.slice(1);
  };

  /** @param {string} w @param {string} c */
  const decorate = (w, c) => {
    if (c in OPENERS) return ok(OPENERS[c]) ? c + w + OPENERS[c] : c + w;
    if (c in CLOSERS) return ok(CLOSERS[c]) ? CLOSERS[c] + w + c : w + c;
    if (SUFFIX.has(c)) return w + c;
    if (WRAP.has(c)) return c + w + c;
    if (PREFIX.has(c)) return c + w;
    return w + c + word(); // joiners like - / = + & | \
  };

  const capsRate = focusCaps ? 0.5 : 0.15;
  const symbolRate = focusSymbols.length ? 0.55 : 0.12;
  const digitRate = focusDigits.length ? 0.5 : letters.length ? 0.1 : 1;

  /** @type {string[]} */
  const tokens = [];
  let size = 0;
  while (size < length) {
    let t = digits.length && rand() < digitRate ? number() : word();
    if (letters.length && t[0] && isLetter(t[0]) && rand() < capsRate) t = capsQueue.length ? capitalWord() : capitalize(t);
    if (symbols.length && rand() < symbolRate) {
      t = decorate(t, focusSymbols.length && rand() < 0.75 ? pick(rand, focusSymbols) : pick(rand, symbols));
    }
    tokens.push(t);
    size += t.length + 1;
  }
  return tokens.join(" ");
}

/**
 * Text for a lesson on a layout.
 * @param {string} layoutId @param {number} index @param {{ length?: number, rand?: () => number }} [opts]
 */
export function lessonText(layoutId, index, { length = 150, rand = Math.random } = {}) {
  const { allowed, focus } = lessonKeys(layoutId, index);
  return generateText({ allowed, focus, length, rand });
}
