/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// In-browser checks of the keyboard and chart rendering.
import { assert, run, test } from "./harness.js";
import { LAYOUTS, ROWS } from "../../src/core/layouts.js";
import { applyHeat, highlightKeys, renderKeyboard } from "../../src/ui/keyboard.js";
import { renderLineChart } from "../../src/ui/chart.js";

const kb = /** @type {HTMLElement} */ (document.getElementById("kb"));
const chart = /** @type {HTMLElement} */ (document.getElementById("chart"));

test("the keyboard draws every key with a finger colour, on every layout", () => {
  for (const id of Object.keys(LAYOUTS)) {
    renderKeyboard(kb, id);
    const keys = kb.querySelectorAll(".key");
    assert(keys.length === ROWS.flat().length, `${id}: ${keys.length} keys`);
    for (const k of /** @type {NodeListOf<HTMLElement>} */ (keys)) {
      assert(k.dataset.finger && k.dataset.finger !== "none", `${id} ${k.dataset.code} has no finger`);
      const bg = getComputedStyle(k).backgroundColor;
      assert(bg && bg !== "rgba(0, 0, 0, 0)", `${id} ${k.dataset.code} has no colour`);
    }
  }
  renderKeyboard(kb, "dvorak");
  const f = kb.querySelector('[data-code="KeyF"] .key-label')?.textContent;
  assert(f === "U", `Dvorak's F key shows ${f}`);
});

test("keys fit side by side: rows don't wrap", () => {
  renderKeyboard(kb, "qwerty");
  for (const row of kb.querySelectorAll(".kb-row")) {
    const tops = new Set([...row.children].map((c) => Math.round(c.getBoundingClientRect().top)));
    assert(tops.size === 1, "a row wrapped");
  }
});

test("the next key is highlighted", () => {
  renderKeyboard(kb, "qwerty");
  highlightKeys(kb, ["KeyJ", "ShiftLeft"]);
  const next = [...kb.querySelectorAll(".is-next")].map((k) => /** @type {HTMLElement} */ (k).dataset.code);
  assert(next.join() === "ShiftLeft,KeyJ" || next.join() === "KeyJ,ShiftLeft", next.join());
});

test("the heatmap colours keys with data and labels them", () => {
  renderKeyboard(kb, "qwerty", { describe: true });
  applyHeat(kb, "qwerty", { f: { hits: 99, misses: 1, ms: 99 * 150, timed: 99 }, j: { hits: 7, misses: 3, ms: 7 * 700, timed: 7 } }, "accuracy");
  const f = /** @type {HTMLElement} */ (kb.querySelector('[data-code="KeyF"]'));
  const j = /** @type {HTMLElement} */ (kb.querySelector('[data-code="KeyJ"]'));
  const q = /** @type {HTMLElement} */ (kb.querySelector('[data-code="KeyQ"]'));
  assert(f.dataset.heat === "4", `F heat ${f.dataset.heat}`);
  assert(j.dataset.heat === "0", `J heat ${j.dataset.heat}`);
  assert(q.dataset.heat === "none", `Q heat ${q.dataset.heat}`);
  assert(/99% accurate/.test(f.getAttribute("aria-label") ?? ""), f.getAttribute("aria-label") ?? "");
  applyHeat(kb, "qwerty", { f: { hits: 99, misses: 1, ms: 99 * 150, timed: 99 } }, "speed");
  assert(f.dataset.heat === "4", `F speed heat ${f.dataset.heat}`);
});

test("the chart draws a line with no NaN, and describes itself", () => {
  const svg = renderLineChart(chart, [12, 18.5, 22, 30, 28], { label: "Speed", unit: "wpm", min: 0 });
  const d = svg.querySelector("path.line")?.getAttribute("d") ?? "";
  assert(d.startsWith("M") && !d.includes("NaN"), d);
  assert(/Latest 28 wpm, best 30 wpm/.test(svg.getAttribute("aria-label") ?? ""), svg.getAttribute("aria-label") ?? "");
  const one = renderLineChart(chart, [40], { label: "Speed", unit: "wpm", min: 0 });
  assert(!one.innerHTML.includes("NaN"), "single point");
  const none = renderLineChart(chart, [], { label: "Speed", unit: "wpm" });
  assert(!none.querySelector("path.line") && !none.innerHTML.includes("NaN"), "empty");
});

run();
