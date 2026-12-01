/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The on-screen keyboard: finger colours, the next key, and the heatmap.
import { FINGER_NAMES, ROWS, SPECIAL_LABELS, fingerForCode, getLayout } from "../core/layouts.js";
import { isLetter } from "../core/lessons.js";

/** @typedef {import("../core/session.js").KeyStat} KeyStat */

const WIDE = /** @type {Record<string, string>} */ ({
  Backspace: "2", Tab: "1.5", Backslash: "1.5", CapsLock: "1.75", Enter: "2.25",
  ShiftLeft: "2.25", ShiftRight: "2.75", Space: "6.25",
});

/**
 * Draw the keyboard for a layout into `el`, replacing what was there.
 * @param {HTMLElement} el @param {string} layoutId
 * @param {{ describe?: boolean }} [opts] describe: give each key a label for screen readers
 */
export function renderKeyboard(el, layoutId, { describe = false } = {}) {
  const layout = getLayout(layoutId);
  el.replaceChildren();
  el.classList.add("kb");
  for (const row of ROWS) {
    const r = document.createElement("div");
    r.className = "kb-row";
    for (const code of row) {
      const key = document.createElement("span");
      key.className = "key";
      key.dataset.code = code;
      key.dataset.finger = fingerForCode(code) ?? "none";
      if (WIDE[code]) key.dataset.w = WIDE[code];
      const pair = layout.map[code];
      const label = document.createElement("span");
      label.className = "key-label";
      if (SPECIAL_LABELS[code]) {
        label.textContent = SPECIAL_LABELS[code];
        key.classList.add("key-special");
      } else if (pair) {
        const [plain, shifted] = pair;
        label.textContent = isLetter(plain) ? plain.toUpperCase() : plain;
        if (!isLetter(plain)) {
          const top = document.createElement("span");
          top.className = "key-shift";
          top.textContent = shifted;
          key.append(top);
        }
      }
      if (code === "KeyF" || code === "KeyJ") key.classList.add("key-bump");
      key.append(label);
      if (describe) {
        key.setAttribute("role", "img");
        key.setAttribute("aria-label", label.textContent ?? code);
      }
      r.append(key);
    }
    el.append(r);
  }
}

/** Mark the keys to press next. @param {HTMLElement} el @param {string[]} codes */
export function highlightKeys(el, codes) {
  for (const k of el.querySelectorAll(".key.is-next")) k.classList.remove("is-next");
  for (const code of codes) el.querySelector(`.key[data-code="${code}"]`)?.classList.add("is-next");
}

/** Dim keys not yet learned. @param {HTMLElement} el @param {string} layoutId @param {Set<string>} allowed */
export function dimUnlearned(el, layoutId, allowed) {
  const map = getLayout(layoutId).map;
  for (const k of /** @type {NodeListOf<HTMLElement>} */ (el.querySelectorAll(".key"))) {
    const pair = map[k.dataset.code ?? ""];
    const learned = pair ? allowed.has(pair[0]) || allowed.has(pair[1]) : k.dataset.code?.startsWith("Shift") ? [...allowed].some((c) => isLetter(c) && c !== c.toLowerCase()) : false;
    k.classList.toggle("is-dim", !learned);
  }
}

/**
 * Heat bucket for a key, 0 (needs work) to 4 (great), or null without enough data.
 * @param {KeyStat | undefined} k @param {"accuracy" | "speed"} metric @param {number} [minSamples]
 */
export function heatBucket(k, metric, minSamples = 5) {
  if (!k || k.hits + k.misses < minSamples) return null;
  if (metric === "accuracy") {
    const acc = (k.hits / (k.hits + k.misses)) * 100;
    return acc >= 98 ? 4 : acc >= 95 ? 3 : acc >= 90 ? 2 : acc >= 80 ? 1 : 0;
  }
  if (!k.timed) return null;
  const ms = k.ms / k.timed;
  return ms < 200 ? 4 : ms < 300 ? 3 : ms < 420 ? 2 : ms < 600 ? 1 : 0;
}

/**
 * Colour keys by accuracy or speed, from the stats of both characters on each key.
 * @param {HTMLElement} el @param {string} layoutId @param {Record<string, KeyStat>} keys @param {"accuracy" | "speed"} metric
 */
export function applyHeat(el, layoutId, keys, metric) {
  const map = getLayout(layoutId).map;
  for (const k of /** @type {NodeListOf<HTMLElement>} */ (el.querySelectorAll(".key"))) {
    const code = k.dataset.code ?? "";
    const pair = map[code];
    const label = k.querySelector(".key-label")?.textContent ?? code;
    if (!pair) {
      delete k.dataset.heat;
      continue;
    }
    /** @type {KeyStat} */
    const sum = { hits: 0, misses: 0, ms: 0, timed: 0 };
    for (const ch of new Set(pair)) {
      const s = keys[ch];
      if (!s) continue;
      sum.hits += s.hits; sum.misses += s.misses; sum.ms += s.ms; sum.timed += s.timed;
    }
    const bucket = heatBucket(sum, metric);
    if (bucket === null) {
      k.dataset.heat = "none";
      k.setAttribute("aria-label", `${label}: not enough practice yet`);
      k.title = `${label}: not enough practice yet`;
    } else {
      k.dataset.heat = String(bucket);
      const acc = Math.round((sum.hits / (sum.hits + sum.misses)) * 100);
      const speed = sum.timed ? `${Math.round(sum.ms / sum.timed)} ms per key` : "speed not measured yet";
      const text = `${label}: ${acc}% accurate, ${speed}`;
      k.setAttribute("aria-label", text);
      k.title = text;
    }
  }
}

/** The finger legend. @param {HTMLElement} el */
export function renderLegend(el) {
  el.replaceChildren();
  const fingers = /** @type {(keyof typeof FINGER_NAMES)[]} */ (["l-pinky", "l-ring", "l-middle", "l-index", "thumb", "r-index", "r-middle", "r-ring", "r-pinky"]);
  for (const f of fingers) {
    const li = document.createElement("li");
    const sw = document.createElement("span");
    sw.className = "swatch";
    sw.dataset.finger = f;
    const name = FINGER_NAMES[f].replace(/^either /, "");
    li.append(sw, name[0].toUpperCase() + name.slice(1));
    el.append(li);
  }
}
