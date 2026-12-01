/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Keyboard layouts, by physical key position (KeyboardEvent.code), and which
// finger types each key.

/** @typedef {"l-pinky" | "l-ring" | "l-middle" | "l-index" | "r-index" | "r-middle" | "r-ring" | "r-pinky" | "thumb"} Finger */
/** @typedef {Record<string, [string, string]>} KeyMap  code -> [unshifted, shifted] */
/** @typedef {{ id: string, name: string, map: KeyMap }} Layout */

/** Rows of the on-screen keyboard (ANSI). */
export const ROWS = [
  ["Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "Backspace"],
  ["Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash"],
  ["CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Enter"],
  ["ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftRight"],
  ["Space"],
];

/** Labels for keys that don't type a character. */
export const SPECIAL_LABELS = /** @type {Record<string, string>} */ ({
  Backspace: "Backspace", Tab: "Tab", CapsLock: "Caps", Enter: "Enter",
  ShiftLeft: "Shift", ShiftRight: "Shift", Space: "Space",
});

/** @type {Record<Finger, string>} */
export const FINGER_NAMES = {
  "l-pinky": "left little finger",
  "l-ring": "left ring finger",
  "l-middle": "left middle finger",
  "l-index": "left index finger",
  "r-index": "right index finger",
  "r-middle": "right middle finger",
  "r-ring": "right ring finger",
  "r-pinky": "right little finger",
  thumb: "either thumb",
};

/** @type {Record<Finger, string[]>} */
const FINGER_KEYS = {
  "l-pinky": ["Backquote", "Digit1", "Tab", "KeyQ", "CapsLock", "KeyA", "ShiftLeft", "KeyZ"],
  "l-ring": ["Digit2", "KeyW", "KeyS", "KeyX"],
  "l-middle": ["Digit3", "KeyE", "KeyD", "KeyC"],
  "l-index": ["Digit4", "Digit5", "KeyR", "KeyT", "KeyF", "KeyG", "KeyV", "KeyB"],
  "r-index": ["Digit6", "Digit7", "KeyY", "KeyU", "KeyH", "KeyJ", "KeyN", "KeyM"],
  "r-middle": ["Digit8", "KeyI", "KeyK", "Comma"],
  "r-ring": ["Digit9", "KeyO", "KeyL", "Period"],
  "r-pinky": ["Digit0", "Minus", "Equal", "KeyP", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Slash", "ShiftRight", "Enter", "Backspace"],
  thumb: ["Space"],
};

/** @type {Record<string, Finger>} */
export const FINGER_OF_CODE = {};
for (const [finger, codes] of Object.entries(FINGER_KEYS)) {
  for (const code of codes) FINGER_OF_CODE[code] = /** @type {Finger} */ (finger);
}

/** The finger for a physical key. @param {string} code @returns {Finger | null} */
export function fingerForCode(code) {
  return FINGER_OF_CODE[code] ?? null;
}

const LETTER_CODES = "QWERTYUIOPASDFGHJKLZXCVBNM".split("").map((c) => `Key${c}`);

/** @type {KeyMap} */
const QWERTY = {
  Backquote: ["`", "~"], Digit1: ["1", "!"], Digit2: ["2", "@"], Digit3: ["3", "#"], Digit4: ["4", "$"],
  Digit5: ["5", "%"], Digit6: ["6", "^"], Digit7: ["7", "&"], Digit8: ["8", "*"], Digit9: ["9", "("],
  Digit0: ["0", ")"], Minus: ["-", "_"], Equal: ["=", "+"],
  BracketLeft: ["[", "{"], BracketRight: ["]", "}"], Backslash: ["\\", "|"],
  Semicolon: [";", ":"], Quote: ["'", '"'],
  Comma: [",", "<"], Period: [".", ">"], Slash: ["/", "?"],
  Space: [" ", " "],
};
for (const code of LETTER_CODES) {
  const c = code.slice(3).toLowerCase();
  QWERTY[code] = [c, c.toUpperCase()];
}

/**
 * A layout as changes from QWERTY.
 * @param {Record<string, string>} pairs code -> "ab" (unshifted, shifted); a single letter means its capital
 */
function derive(pairs) {
  /** @type {KeyMap} */
  const map = { ...QWERTY };
  for (const [code, chars] of Object.entries(pairs)) {
    map[code] = chars.length === 1 ? [chars, chars.toUpperCase()] : [chars[0], chars[1]];
  }
  return map;
}

const DVORAK = derive({
  Minus: "[{", Equal: "]}",
  KeyQ: "'\"", KeyW: ",<", KeyE: ".>", KeyR: "p", KeyT: "y", KeyY: "f", KeyU: "g", KeyI: "c", KeyO: "r", KeyP: "l",
  BracketLeft: "/?", BracketRight: "=+",
  KeyA: "a", KeyS: "o", KeyD: "e", KeyF: "u", KeyG: "i", KeyH: "d", KeyJ: "h", KeyK: "t", KeyL: "n", Semicolon: "s", Quote: "-_",
  KeyZ: ";:", KeyX: "q", KeyC: "j", KeyV: "k", KeyB: "x", KeyN: "b", KeyM: "m", Comma: "w", Period: "v", Slash: "z",
});

const COLEMAK = derive({
  KeyE: "f", KeyR: "p", KeyT: "g", KeyY: "j", KeyU: "l", KeyI: "u", KeyO: "y", KeyP: ";:",
  KeyS: "r", KeyD: "s", KeyF: "t", KeyG: "d", KeyJ: "n", KeyK: "e", KeyL: "i", Semicolon: "o",
  KeyN: "k",
});

/** Layouts you can learn in Keystride. @type {Record<string, Layout>} */
export const LAYOUTS = {
  qwerty: { id: "qwerty", name: "QWERTY (US)", map: QWERTY },
  dvorak: { id: "dvorak", name: "Dvorak", map: DVORAK },
  colemak: { id: "colemak", name: "Colemak", map: COLEMAK },
};

/**
 * Other common system layouts, only to recognise them and explain the
 * mismatch. Only the letter keys that differ from QWERTY matter here.
 * @type {Record<string, Layout>}
 */
const OTHER_LAYOUTS = {
  azerty: { id: "azerty", name: "AZERTY (French or Belgian)", map: derive({ KeyQ: "a", KeyW: "z", KeyA: "q", KeyZ: "w", Semicolon: "m", KeyM: ",?" }) },
  qwertz: { id: "qwertz", name: "QWERTZ (German, Swiss or Central European)", map: derive({ KeyY: "z", KeyZ: "y" }) },
};

/** @param {string} id */
export function getLayout(id) {
  return LAYOUTS[id] ?? LAYOUTS.qwerty;
}

/**
 * Where a character is on a layout: the key and whether Shift is needed.
 * @param {string} layoutId @param {string} ch
 * @returns {{ code: string, shift: boolean } | null}
 */
export function keyForChar(layoutId, ch) {
  const map = getLayout(layoutId).map;
  for (const [code, [plain]] of Object.entries(map)) {
    if (plain === ch) return { code, shift: false };
  }
  for (const [code, [, shifted]] of Object.entries(map)) {
    if (shifted === ch) return { code, shift: true };
  }
  return null;
}

/**
 * The finger that types a character (the key's finger; Shift is the other hand's little finger).
 * @param {string} layoutId @param {string} ch
 * @returns {Finger | null}
 */
export function fingerForChar(layoutId, ch) {
  const k = keyForChar(layoutId, ch);
  return k ? fingerForCode(k.code) : null;
}

/**
 * The Shift key to hold for a key: the one on the other hand.
 * @param {string} code
 */
export function shiftKeyFor(code) {
  const f = fingerForCode(code);
  return f && f.startsWith("l-") ? "ShiftRight" : "ShiftLeft";
}

/**
 * The character a physical key types on a layout.
 * @param {string} layoutId @param {string} code @param {boolean} shift
 * @returns {string | null}
 */
export function charForCode(layoutId, code, shift) {
  const pair = getLayout(layoutId).map[code];
  return pair ? pair[shift ? 1 : 0] : null;
}

/**
 * Guess the system keyboard layout from keys pressed: physical key -> the
 * character the system produced (unshifted, lower case). Ties go to
 * `preferred`, so keys that are the same everywhere don't count against it.
 * @param {Record<string, string>} samples
 * @param {string} [preferred]
 * @returns {{ id: string, name: string, matches: number, total: number } | null}
 */
export function detectLayout(samples, preferred = "qwerty") {
  const entries = Object.entries(samples).filter(([code]) => code in QWERTY && code !== "Space");
  if (entries.length === 0) return null;
  const candidates = [getLayout(preferred), ...Object.values(LAYOUTS), ...Object.values(OTHER_LAYOUTS)];
  let best = null;
  for (const layout of candidates) {
    let matches = 0;
    for (const [code, ch] of entries) {
      const pair = layout.map[code];
      if (pair && (pair[0] === ch.toLowerCase() || pair[0] === ch)) matches++;
    }
    if (!best || matches > best.matches) best = { id: layout.id, name: layout.name, matches, total: entries.length };
  }
  return best;
}
