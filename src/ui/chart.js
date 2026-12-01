/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// A small SVG line chart, no libraries.

const NS = "http://www.w3.org/2000/svg";
const W = 640;
const H = 200;
const PAD = { top: 14, right: 16, bottom: 26, left: 44 };

/**
 * @param {string} tag @param {Record<string, string | number>} attrs
 * @returns {SVGElement}
 */
function svg(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return /** @type {SVGElement} */ (el);
}

/** Rounded steps for an axis. @param {number} lo @param {number} hi */
export function niceTicks(lo, hi, count = 4) {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  if (ticks[ticks.length - 1] < hi) ticks.push(Math.round((start + ticks.length * step) * 1e6) / 1e6);
  return ticks;
}

/**
 * Draw a line chart into `host` (replacing its content).
 * @param {Element} host
 * @param {number[]} values oldest first
 * @param {{ label: string, unit: string, min?: number, max?: number, className?: string }} opts
 */
export function renderLineChart(host, values, { label, unit, min, max, className = "" }) {
  host.replaceChildren();
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: `chart ${className}`, role: "img" });
  const last = values[values.length - 1];
  const best = values.length ? Math.max(...values) : 0;
  const summary = values.length
    ? `${label}: ${values.length} sessions. Latest ${Math.round(last)} ${unit}, best ${Math.round(best)} ${unit}.`
    : `${label}: no sessions yet.`;
  root.setAttribute("aria-label", summary);
  const title = svg("title");
  title.textContent = summary;
  root.append(title);

  const lo = min ?? (values.length ? Math.min(...values) : 0);
  const hi = max ?? (values.length ? Math.max(...values) : 1);
  const ticks = niceTicks(Math.min(lo, hi), Math.max(hi, lo + 1));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (/** @type {number} */ i) => PAD.left + (values.length <= 1 ? plotW / 2 : (i / (values.length - 1)) * plotW);
  const y = (/** @type {number} */ v) => PAD.top + plotH - ((v - y0) / (y1 - y0 || 1)) * plotH;

  for (const t of ticks) {
    root.append(svg("line", { x1: PAD.left, x2: W - PAD.right, y1: y(t), y2: y(t), class: "grid" }));
    const tx = svg("text", { x: PAD.left - 8, y: y(t) + 4, class: "tick", "text-anchor": "end" });
    tx.textContent = String(t);
    root.append(tx);
  }
  const axis = svg("text", { x: PAD.left, y: H - 6, class: "tick" });
  axis.textContent = values.length ? `Last ${values.length} sessions, oldest to newest` : "Practise to see your progress here";
  root.append(axis);

  if (values.length) {
    const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    root.append(svg("path", { d, class: "line" }));
    root.append(svg("circle", { cx: x(values.length - 1), cy: y(last), r: 4.5, class: "dot" }));
  }
  host.append(root);
  return root;
}
