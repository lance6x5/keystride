/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// Driven by scripts/test-browser.mjs: types into the real app with synthetic
// key events (Input.dispatchKeyEvent), as a keyboard would.
import { keyForChar } from "../../src/core/layouts.js";

const VK = /** @type {Record<string, number>} */ ({
  Space: 32, Semicolon: 186, Equal: 187, Comma: 188, Minus: 189, Period: 190, Slash: 191, Backquote: 192,
  BracketLeft: 219, Backslash: 220, BracketRight: 221, Quote: 222,
});

/** @param {string} code */
function vkFor(code) {
  if (code.startsWith("Key")) return code.charCodeAt(3);
  if (code.startsWith("Digit")) return code.charCodeAt(5);
  return VK[code] ?? 0;
}

/**
 * @param {{ cdp: any, base: string, navigate: (u: string) => Promise<void>, waitLoaded: (u: string) => Promise<void>, stopServer: () => Promise<boolean>, sleep: (ms: number) => Promise<void> }} ctx
 */
export default async function typingSuite({ cdp, base, navigate, waitLoaded, stopServer, sleep }) {
  /** @type {{ name: string, ok: boolean, detail?: string }[]} */
  const results = [];
  /** @param {string} name @param {unknown} ok @param {unknown} [detail] */
  const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), ...(ok ? {} : { detail: String(detail) }) });
  /** @param {string} expr */
  const js = (expr) => cdp.evaluate(expr);
  /** @param {string} expr @param {number} [ms] */
  const waitFor = async (expr, ms = 10000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await js(expr).catch(() => null);
      if (v) return v;
      await sleep(50);
    }
    return null;
  };
  /**
   * Press a key. `key` is what the system types; `code` the physical key.
   * @param {string} key @param {string} code @param {boolean} [shift]
   */
  const press = async (key, code, shift = false) => {
    const vk = key === "Backspace" ? 8 : vkFor(code);
    if (shift) await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, modifiers: 8 });
    const text = key.length === 1 ? key : undefined;
    await cdp.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key, code, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0, ...(text ? { text, unmodifiedText: text } : {}) });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0 });
    if (shift) await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, modifiers: 0 });
  };
  /** Type a character on US QWERTY. @param {string} ch */
  const typeChar = async (ch) => {
    const k = keyForChar("qwerty", ch);
    if (!k) throw new Error(`can't type ${JSON.stringify(ch)}`);
    await press(ch, k.code, k.shift);
  };
  const pos = () => js("__keystride.session.pos");

  check("app loads under the sub-path with debug hooks", await waitFor("window.__keystride && location.pathname.startsWith('/keystride/')"));
  check("24 lessons are listed", (await js("document.querySelectorAll('#lesson-list button').length")) === 24);

  // ---- Lesson 1, typed with one mistake fixed by Backspace ----
  await js("document.querySelector('#lesson-list button').click()");
  check("the lesson opens with the typing area focused", await waitFor("!document.getElementById('view-practice').hidden && document.activeElement.id === 'type-input'"));
  const target = /** @type {string} */ (await js("__keystride.session.target"));
  check("lesson 1 text uses only f, j and space", /^[fj ]+$/.test(target) && target.length > 100, target);
  check("the next key is shown on the keyboard with its finger", await js("document.querySelector('#kb-practice .key.is-next') !== null && /index finger/.test(document.getElementById('next-hint').textContent)"),
    await js("document.getElementById('next-hint').textContent"));

  for (const ch of target.slice(0, 5)) await typeChar(ch);
  const wrong = target[5] === "f" ? "j" : "f";
  await typeChar(wrong);
  check("a wrong key is counted and marked in the text", (await js("document.getElementById('stat-err').textContent")) === "1" && (await js("document.querySelectorAll('#text .ch.bad').length")) === 1);
  await press("Backspace", "Backspace");
  check("Backspace goes back one character", (await pos()) === 5);

  const half = Math.floor(target.length / 2);
  for (let i = 5; i < half; i++) {
    await typeChar(target[i]);
    await sleep(15);
  }
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 420, height: 820, deviceScaleFactor: 1, mobile: false });
  await sleep(300);
  check("resizing keeps the typed text", (await pos()) === half && (await js("document.getElementById('text').textContent")) === target && (await js("document.querySelectorAll('#text .ch.ok').length")) === half,
    `pos ${await pos()}`);
  check("the current character stays in view after resizing", await js(`(() => {
    const t = document.getElementById('text'), c = t.querySelector('.cur');
    const a = t.getBoundingClientRect(), b = c.getBoundingClientRect();
    return b.top >= a.top - 1 && b.bottom <= a.bottom + 1;
  })()`));
  check("the keyboard fits a narrow window", await js(`(() => {
    const kb = document.getElementById('kb-practice'), wrap = document.getElementById('kb-wrap');
    const last = kb.querySelector('[data-code=Backspace]').getBoundingClientRect();
    return kb.getBoundingClientRect().width <= wrap.clientWidth + 1 && last.right <= innerWidth;
  })()`));
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  for (let i = half; i < target.length; i++) {
    await typeChar(target[i]);
    await sleep(15);
  }
  check("results appear at the end", await waitFor("!document.getElementById('results').hidden"));
  const shown = await js("({ wpm: +document.getElementById('res-wpm').textContent, acc: +document.getElementById('res-acc').textContent, err: +document.getElementById('res-err').textContent })");
  const expectAcc = Math.round(((target.length) / (target.length + 1)) * 100);
  check("WPM is shown", shown.wpm > 0, JSON.stringify(shown));
  check("accuracy and errors are shown (one mistake)", shown.acc === expectAcc && shown.err === 1, JSON.stringify(shown));
  check("the result is announced for screen readers", await waitFor("/words per minute/.test(document.getElementById('announce').textContent)"));
  check("focus moves to the results", await js("document.activeElement.id === 'results-title'"));

  const saved = await js("JSON.parse(localStorage.getItem('keystride.progress'))");
  const h = saved?.history?.[0];
  check("the result is saved on this device", saved?.history?.length === 1 && h.mode === "lesson" && h.lesson === "home-1", JSON.stringify(saved?.history));
  check("saved WPM and accuracy match what's shown", h && Math.abs(h.wpm - shown.wpm) <= 0.55 && Math.abs(h.accuracy - shown.acc) <= 0.55, JSON.stringify(h));
  check("the lesson is saved as passed", saved?.lessons?.["qwerty:home-1"]?.passed === true, JSON.stringify(saved?.lessons));
  check("per-key stats are saved", saved?.keys?.f?.hits > 0 && saved?.keys?.j?.hits > 0, JSON.stringify(saved?.keys));

  // ---- After a reload ----
  await cdp.send("Page.reload", {});
  await waitLoaded(base + "index.html?debug=1");
  await waitFor("window.__keystride");
  check("after a reload, lesson 1 shows as passed", await js("document.querySelector('#lesson-list button').classList.contains('is-passed') && /Passed/.test(document.querySelector('#lesson-list button').textContent)"));
  check("the daily goal counts today's practice", await js("parseFloat(document.getElementById('goal-today').textContent) > 0"));

  await js("document.querySelector('.nav-btn[data-view=progress]').click()");
  check("progress shows a WPM chart", await waitFor("document.querySelector('#chart-wpm path.line') !== null"));
  check("the heatmap colours F", await js("['0','1','2','3','4'].includes(document.querySelector('#kb-heat [data-code=KeyF]').dataset.heat)"),
    await js("document.querySelector('#kb-heat [data-code=KeyF]').dataset.heat"));
  check("lessons passed tile reads 1 of 24", (await js("document.getElementById('tile-lessons').textContent")) === "1 of 24");

  // ---- Stop on errors ----
  await js("document.querySelector('.nav-btn[data-view=settings]').click()");
  await js("document.getElementById('set-stop').click()");
  check("stop on errors is saved", await js("JSON.parse(localStorage.getItem('keystride.progress')).settings.stopOnError === true"));
  await js("document.querySelector('.nav-btn[data-view=learn]').click()");
  await js("document.querySelectorAll('#lesson-list button')[1].click()");
  await waitFor("document.activeElement.id === 'type-input'");
  const t2 = /** @type {string} */ (await js("__keystride.session.target"));
  await typeChar(t2[0] === "d" ? "k" : "d");
  check("with stop on errors, a wrong key doesn't move on", (await pos()) === 0 && (await js("document.getElementById('stat-err').textContent")) === "1");
  await typeChar(t2[0]);
  check("the right key then moves on", (await pos()) === 1);

  // ---- A system keyboard that isn't QWERTY ----
  await js("document.getElementById('btn-restart').click()");
  await waitFor("document.activeElement.id === 'type-input'");
  await press("a", "KeyQ");
  await press("z", "KeyW");
  await press("q", "KeyA");
  check("an AZERTY keyboard is recognised and explained", await waitFor("!document.getElementById('layout-banner').hidden && /AZERTY/.test(document.getElementById('layout-banner-text').textContent)"),
    await js("document.getElementById('layout-banner-text').textContent"));
  await js("document.getElementById('btn-use-positions').click()");
  check("'Use key positions' is saved", await js("JSON.parse(localStorage.getItem('keystride.progress')).settings.usePositions === true && document.getElementById('layout-banner').hidden"));
  await js("document.getElementById('btn-restart').click()");
  await waitFor("document.activeElement.id === 'type-input'");
  const t3 = /** @type {string} */ (await js("__keystride.session.target"));
  const k3 = keyForChar("qwerty", t3[0]);
  // The system types something else, but the physical key is right.
  await press("x", /** @type {any} */ (k3).code);
  check("with key positions, the physical key counts", (await pos()) === 1 && (await js("document.getElementById('stat-err').textContent")) === "0");

  // ---- Timed test (shortened to 2.5 s for testing) ----
  await navigate(base + "index.html?debug=1&testms=2500");
  await waitFor("window.__keystride");
  await js("document.querySelector('.nav-btn[data-view=test]').click()");
  await js("document.querySelector('input[name=duration][value=\"30\"]').click()");
  await js("document.getElementById('test-source').value = 'letters'");
  await js("document.getElementById('btn-start-test').click()");
  check("a timed test starts", await waitFor("document.activeElement.id === 'type-input' && /Timed test: 30 seconds/.test(document.getElementById('practice-title').textContent)"));
  const t4 = /** @type {string} */ (await js("__keystride.session.target"));
  check("test text is letters and spaces", /^[a-z ]+$/.test(t4), t4.slice(0, 80));
  for (const ch of t4.slice(0, 25)) await press(ch, /** @type {any} */ (keyForChar("qwerty", ch)).code);
  check("the test ends when time is up", await waitFor("!document.getElementById('results').hidden", 8000));
  const hist = await js("JSON.parse(localStorage.getItem('keystride.progress')).history");
  check("the test is saved with its wpm", hist.length === 2 && hist[1].mode === "test" && hist[1].wpm > 0 && hist[1].ms <= 2500, JSON.stringify(hist[1]));

  // ---- Offline ----
  check("the service worker controls the page", await waitFor("navigator.serviceWorker.controller !== null", 15000));
  const cached = await js("caches.keys().then(async (ks) => { const c = await caches.open(ks.find((k) => k.startsWith('keystride-'))); return (await c.keys()).length; })");
  check("the app's files are cached", cached >= 15, cached);
  check("the local server is stopped", await stopServer());
  await cdp.send("Page.reload", { ignoreCache: true });
  await sleep(300);
  await waitLoaded(base + "index.html?debug=1&testms=2500");
  check("the app loads offline", await waitFor("window.__keystride && document.querySelectorAll('#lesson-list button').length === 24"));
  check("progress is still there offline", await js("document.querySelector('#lesson-list button').classList.contains('is-passed')"));
  return results;
}
