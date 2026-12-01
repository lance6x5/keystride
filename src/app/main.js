/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The app: views, the typing loop, progress and settings.
import { FINGER_NAMES, LAYOUTS, charForCode, detectLayout, fingerForCode, getLayout, keyForChar, shiftKeyFor } from "../core/layouts.js";
import { LESSONS, PASS, isLetter, learnedKeys, lessonKeys, lessonTitle, passes } from "../core/lessons.js";
import { backspace, createSession, extend, finish, isFinished, stats, typeChar } from "../core/session.js";
import { generateText, lessonText } from "../core/textgen.js";
import { MIN_SAMPLES, weakKeys } from "../core/weak.js";
import {
  dayKey, emptyProgress, exportProgress, importProgress, loadProgress, recordResult, saveProgress, streak, todayMs,
} from "../core/progress.js";
import { applyHeat, dimUnlearned, highlightKeys, renderKeyboard, renderLegend } from "../ui/keyboard.js";
import { renderLineChart } from "../ui/chart.js";
import { VERSION } from "../version.js";

/** @typedef {import("../core/session.js").Session} Session */
/**
 * @typedef {object} Spec
 * @property {"lesson" | "test" | "weak"} mode
 * @property {string} title
 * @property {number} [lessonIndex]
 * @property {number} [durationMs]
 * @property {Set<string>} allowed
 * @property {() => string} make  the text to type
 * @property {() => string} [more] more text, for timed tests
 * @property {string} from        the view to go back to
 */

const params = new URLSearchParams(location.search);
const DEBUG = params.has("debug");
/** Tests can shorten timed tests: ?debug=1&testms=2000 */
const TEST_MS_OVERRIDE = DEBUG && Number(params.get("testms")) > 0 ? Number(params.get("testms")) : 0;

/** @param {string} id @returns {any} */
const $ = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el;
};

let progress = loadProgress(localStorage);
const save = () => saveProgress(localStorage, progress);
const layoutId = () => progress.settings.layout;

/** @type {Spec | null} */
let spec = null;
/** @type {Session | null} */
let session = null;
/** @type {HTMLSpanElement[]} */
let spans = [];
/** @type {ReturnType<typeof setInterval> | undefined} */
let clock;
/** System-layout detection: physical key -> character typed. */
/** @type {Record<string, string>} */
let samples = {};
let mismatches = 0;
let bannerDismissed = false;

// ---------- Views ----------

const VIEWS = ["learn", "test", "practice", "progress", "settings"];

/** @param {string} view @param {{ focus?: boolean }} [opts] */
function show(view, { focus = true } = {}) {
  if (view !== "practice") stopClock();
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== view;
  for (const b of document.querySelectorAll(".nav-btn")) {
    const btn = /** @type {HTMLElement} */ (b);
    if (btn.dataset.view === view || (view === "practice" && btn.dataset.view === spec?.from)) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  if (view === "learn") renderLearn();
  if (view === "progress") renderProgress();
  if (view === "settings") renderSettings();
  if (focus && view !== "practice") {
    const h = /** @type {HTMLElement | null} */ (document.querySelector(`#view-${view} h1`));
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }
}

for (const b of document.querySelectorAll(".nav-btn")) {
  b.addEventListener("click", () => show(/** @type {HTMLElement} */ (b).dataset.view ?? "learn"));
}

// ---------- Learn ----------

/** @param {number} i */
const lessonRecord = (i) => progress.lessons[`${layoutId()}:${LESSONS[i].id}`];

function nextLessonIndex() {
  const i = LESSONS.findIndex((_, j) => !lessonRecord(j)?.passed);
  return i === -1 ? LESSONS.length - 1 : i;
}

/** @param {number} ms */
const minutes = (ms) => {
  const m = ms / 60000;
  return m >= 10 ? String(Math.round(m)) : String(Math.round(m * 10) / 10);
};

function renderGoal() {
  const now = new Date();
  const goal = progress.settings.dailyGoal;
  const done = todayMs(progress, now);
  const pct = Math.min(100, Math.round((done / (goal * 60000)) * 100));
  $("goal-today").textContent = minutes(done);
  $("goal-target").textContent = String(goal);
  $("goal-fill").style.width = `${pct}%`;
  $("goal-meter").setAttribute("aria-valuenow", String(pct));
  $("goal-meter").setAttribute("aria-valuetext", `${pct}% of today's goal`);
  const s = streak(progress, now);
  $("goal-streak").textContent = s ? `${s}-day streak${pct >= 100 ? ", goal met today" : ""}` : pct >= 100 ? "Goal met today" : "No streak yet";
}

function renderLearn() {
  renderGoal();
  const next = nextLessonIndex();
  const list = $("lesson-list");
  list.replaceChildren();
  let passed = 0;
  LESSONS.forEach((lesson, i) => {
    const rec = lessonRecord(i);
    if (rec?.passed) passed++;
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lesson";
    btn.dataset.index = String(i);
    if (rec?.passed) btn.classList.add("is-passed");
    if (i === next && !rec?.passed) btn.classList.add("is-next");
    const num = document.createElement("span");
    num.className = "lesson-num";
    num.textContent = rec?.passed ? "✓" : String(i + 1);
    num.setAttribute("aria-hidden", "true");
    const title = document.createElement("span");
    title.className = "lesson-title";
    title.textContent = `${i + 1}. ${lessonTitle(layoutId(), i)}`;
    const status = document.createElement("span");
    status.className = "lesson-status";
    status.textContent = rec?.passed
      ? `Passed · best ${Math.round(rec.bestWpm)} wpm, ${Math.round(rec.bestAccuracy)}%`
      : rec
        ? `Tried ${rec.attempts}× · best ${Math.round(rec.bestWpm)} wpm, ${Math.round(rec.bestAccuracy)}%`
        : i === next ? "Up next" : "Not started";
    btn.append(num, title, status);
    btn.addEventListener("click", () => startLesson(i));
    li.append(btn);
    list.append(li);
  });
  $("lesson-count").textContent = `${passed} of ${LESSONS.length} passed`;
  const nextRec = lessonRecord(next);
  $("btn-continue").textContent = passed === 0 && !nextRec
    ? `Start lesson 1: ${lessonTitle(layoutId(), 0)}`
    : nextRec?.passed ? `Practise lesson ${next + 1} again` : `Continue: lesson ${next + 1}, ${lessonTitle(layoutId(), next)}`;
  const weak = currentWeakKeys();
  $("btn-weak").disabled = weak.length === 0;
  $("weak-note").textContent = weak.length
    ? `Your weakest keys right now: ${weak.map(showChar).join(", ")}.`
    : `Weak-key drills open up once you've typed keys at least ${MIN_SAMPLES} times each and some need work.`;
}

$("btn-continue").addEventListener("click", () => startLesson(nextLessonIndex()));
$("btn-weak").addEventListener("click", () => startWeak());

/** @param {string} ch */
function showChar(ch) {
  return ch === " " ? "Space" : ch;
}

function currentWeakKeys() {
  return weakKeys(progress.keys, { count: 5, allowed: lessonKeys(layoutId(), LESSONS.length - 1).allowed });
}

// ---------- Starting practice ----------

/** @param {number} i */
function startLesson(i) {
  const { allowed } = lessonKeys(layoutId(), i);
  startPractice({
    mode: "lesson",
    title: `Lesson ${i + 1}: ${lessonTitle(layoutId(), i)}`,
    lessonIndex: i,
    allowed,
    make: () => lessonText(layoutId(), i),
    from: "learn",
  });
}

/** @param {number} seconds @param {string} source */
function startTest(seconds, source) {
  const lay = getLayout(layoutId());
  /** @type {Set<string>} */
  let allowed;
  if (source === "letters") {
    allowed = new Set([" ", ...Object.values(lay.map).map(([c]) => c).filter((c) => isLetter(c))]);
  } else if (source === "full") {
    allowed = lessonKeys(layoutId(), LESSONS.length - 1).allowed;
  } else {
    allowed = learnedKeys(layoutId(), nextLessonIndex());
  }
  const label = seconds < 60 ? `${seconds} seconds` : `${seconds / 60} minute${seconds === 60 ? "" : "s"}`;
  startPractice({
    mode: "test",
    title: `Timed test: ${label}`,
    durationMs: TEST_MS_OVERRIDE || seconds * 1000,
    allowed,
    make: () => generateText({ allowed, length: 400 }),
    more: () => generateText({ allowed, length: 300 }),
    from: "test",
  });
}

function startWeak() {
  const weak = currentWeakKeys();
  if (!weak.length) return;
  const allowed = new Set([...learnedKeys(layoutId(), nextLessonIndex()), ...weak]);
  startPractice({
    mode: "weak",
    title: `Weak keys: ${weak.map(showChar).join(" ")}`,
    allowed,
    make: () => generateText({ allowed, focus: weak, length: 150 }),
    from: "learn",
  });
}

/** @param {Spec} s */
function startPractice(s) {
  stopClock();
  spec = s;
  session = createSession(s.make(), { stopOnError: progress.settings.stopOnError });
  renderText();
  $("results").hidden = true;
  $("typing").hidden = false;
  $("practice-title").textContent = s.title;
  $("stat-time-label").textContent = s.durationMs ? "Time left" : "Time";
  $("mode-hint").textContent = progress.settings.stopOnError
    ? "Stop on errors is on: press the right key to move on."
    : "Mistakes are marked in red. Fix them with Backspace, or keep going.";
  const kb = $("kb-practice");
  renderKeyboard(kb, layoutId());
  dimUnlearned(kb, layoutId(), s.allowed);
  $("kb-wrap").hidden = !progress.settings.showKeyboard;
  renderLegend($("finger-legend"));
  show("practice");
  updateLive();
  clock = setInterval(tick, 200);
  const input = /** @type {HTMLTextAreaElement} */ ($("type-input"));
  input.value = "";
  input.focus({ preventScroll: true });
  $("practice-title").scrollIntoView({ block: "start", behavior: "instant" });
}

$("btn-back").addEventListener("click", () => show(spec?.from ?? "learn"));
$("btn-restart").addEventListener("click", () => spec && startPractice(spec));
$("btn-again").addEventListener("click", () => spec && startPractice(spec));
$("btn-next").addEventListener("click", () => {
  if (!spec) return;
  if (spec.mode === "lesson") startLesson(Math.min((spec.lessonIndex ?? 0) + 1, LESSONS.length - 1));
  else if (spec.mode === "weak") startWeak();
  else startPractice(spec);
});

$("test-form").addEventListener("submit", (/** @type {SubmitEvent} */ e) => {
  e.preventDefault();
  const form = /** @type {HTMLFormElement} */ ($("test-form"));
  const seconds = Number(new FormData(form).get("duration") ?? 60);
  startTest(seconds, /** @type {HTMLSelectElement} */ ($("test-source")).value);
});

// ---------- The text ----------

function renderText() {
  if (!session) return;
  const el = $("text");
  el.replaceChildren();
  spans = [];
  appendSpans(0);
  el.scrollTop = 0;
}

/** @param {number} from */
function appendSpans(from) {
  if (!session) return;
  const frag = document.createDocumentFragment();
  for (let i = from; i < session.target.length; i++) {
    const sp = document.createElement("span");
    const ch = session.target[i];
    sp.textContent = ch;
    sp.className = ch === " " ? "ch sp" : "ch";
    spans.push(sp);
    frag.append(sp);
  }
  $("text").append(frag);
  paint(from - 1, session.target.length);
}

/** Update the look of characters from..to. @param {number} from @param {number} to */
function paint(from, to) {
  if (!session) return;
  const s = session;
  for (let i = Math.max(0, from); i <= Math.min(to, spans.length - 1); i++) {
    let cls = s.target[i] === " " ? "ch sp" : "ch";
    if (i < s.pos) cls += s.typed[i] === s.target[i] ? (s.missed.has(i) ? " ok fixed" : " ok") : " bad";
    else if (i === s.pos && !isFinished(s)) cls += s.wrongNow ? " cur bad-now" : " cur";
    if (spans[i].className !== cls) spans[i].className = cls;
  }
}

function scrollToCurrent() {
  if (!session) return;
  const el = $("text");
  const cur = spans[Math.min(session.pos, spans.length - 1)];
  if (!cur) return;
  // Show the line before the current one, then the current line.
  const line = parseFloat(getComputedStyle(el).lineHeight) || cur.offsetHeight || 32;
  const row = Math.floor((cur.offsetTop + cur.offsetHeight / 2) / line);
  const want = Math.max(0, (row - 1) * line);
  if (Math.abs(el.scrollTop - want) > 2) el.scrollTop = want;
}

// Keep the current line in view when the window or text size changes; the
// typed text lives in `session`, so nothing is lost.
new ResizeObserver(() => scrollToCurrent()).observe($("text"));

// ---------- Typing ----------

const input = /** @type {HTMLTextAreaElement} */ ($("type-input"));

input.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
  if (!session || isFinished(session)) return;
  if (e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState("AltGraph"))) return;
  if (e.key === "Backspace") {
    e.preventDefault();
    if (backspace(session, performance.now())) afterChange(session.pos, session.pos + 1);
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    return;
  }
  // IME composition and phone keyboards: read the text from the input event.
  if (e.isComposing || e.key === "Unidentified" || e.key === "Process") return;
  if ([...e.key].length !== 1) return; // Shift, Tab, arrows, ...
  e.preventDefault();
  let ch = e.key;
  if (progress.settings.usePositions && e.code) {
    const mapped = charForCode(layoutId(), e.code, e.shiftKey);
    if (mapped) ch = mapped;
  } else {
    checkLayout(e);
  }
  doType(ch);
});

input.addEventListener("input", () => {
  const v = input.value;
  input.value = "";
  if (!session || isFinished(session)) return;
  for (const ch of v) doType(ch === "\n" ? " " : ch);
});

input.addEventListener("focus", () => ($("typing-overlay").hidden = true));
input.addEventListener("blur", () => ($("typing-overlay").hidden = !session || isFinished(session)));

/** @param {string} ch */
function doType(ch) {
  if (!session || !spec) return;
  const before = session.pos;
  const r = typeChar(session, ch, performance.now());
  if (r === "ignored") return;
  if (spec.more && session.target.length - session.pos < 150) {
    const old = session.target.length;
    extend(session, spec.more());
    appendSpans(old);
  }
  afterChange(before, session.pos + 1);
  if (isFinished(session)) complete();
}

/** @param {number} from @param {number} to */
function afterChange(from, to) {
  paint(from - 1, to);
  scrollToCurrent();
  updateLive();
}

function tick() {
  if (!session || !spec) return;
  if (spec.durationMs && session.startT !== null && !isFinished(session)) {
    if (performance.now() - session.startT >= spec.durationMs) {
      finish(session, session.startT + spec.durationMs);
      paint(session.pos - 1, session.pos + 1);
      complete();
      return;
    }
  }
  updateLive();
}

function stopClock() {
  if (clock !== undefined) clearInterval(clock);
  clock = undefined;
}

/** @param {number} ms */
const clockText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function updateLive() {
  if (!session || !spec) return;
  const st = stats(session, performance.now(), spec.durationMs);
  $("stat-wpm").textContent = String(Math.round(st.wpm));
  $("stat-acc").textContent = String(Math.round(st.accuracy));
  $("stat-err").textContent = String(st.errors);
  $("stat-time").textContent = spec.durationMs ? clockText(spec.durationMs - st.ms) : clockText(st.ms);
  updateNextKey();
}

function updateNextKey() {
  if (!session) return;
  const kb = $("kb-practice");
  const ch = isFinished(session) ? undefined : session.target[session.pos];
  if (ch === undefined) {
    highlightKeys(kb, []);
    $("next-hint").textContent = "";
    return;
  }
  const key = keyForChar(layoutId(), ch);
  if (!key) {
    highlightKeys(kb, []);
    $("next-hint").textContent = `Next: ${showChar(ch)}`;
    return;
  }
  const finger = fingerForCode(key.code);
  const fname = finger ? FINGER_NAMES[finger] : "";
  if (key.shift) {
    const shift = shiftKeyFor(key.code);
    const sFinger = fingerForCode(shift);
    highlightKeys(kb, [key.code, shift]);
    $("next-hint").textContent = `Next: ${ch}. Hold ${shift === "ShiftLeft" ? "left" : "right"} Shift with your ${sFinger ? FINGER_NAMES[sFinger] : "little finger"}, press with your ${fname}.`;
  } else {
    highlightKeys(kb, [key.code]);
    $("next-hint").textContent = `Next: ${showChar(ch)}, ${fname}.`;
  }
}

// ---------- Finishing ----------

function complete() {
  if (!session || !spec) return;
  stopClock();
  const st = stats(session, performance.now(), spec.durationMs);
  const lessonIndex = spec.lessonIndex ?? -1;
  const passed = spec.mode === "lesson" && passes(st);
  recordResult(progress, {
    mode: spec.mode,
    lesson: spec.mode === "lesson" ? LESSONS[lessonIndex].id : undefined,
    layout: layoutId(),
    wpm: st.wpm,
    accuracy: st.accuracy,
    errors: st.errors,
    ms: st.ms,
    chars: st.chars,
    keys: session.keys,
    passed,
  }, new Date());
  const saved = save();
  updateLive();
  const wpm = Math.round(st.wpm);
  const acc = Math.round(st.accuracy);
  $("res-wpm").textContent = String(wpm);
  $("res-acc").textContent = String(acc);
  $("res-err").textContent = String(st.errors);
  $("res-time").textContent = clockText(st.ms);
  let msg = "";
  const next = $("btn-next");
  next.hidden = false;
  if (spec.mode === "lesson") {
    if (passed) {
      msg = lessonIndex < LESSONS.length - 1 ? "Lesson passed. On to the next one when you're ready." : "You've passed the final lesson. Well done.";
      next.textContent = "Next lesson";
      next.hidden = lessonIndex >= LESSONS.length - 1;
    } else {
      const need = [];
      if (st.accuracy < PASS.accuracy) need.push(`${PASS.accuracy}% accuracy`);
      if (st.wpm < PASS.wpm) need.push(`${PASS.wpm} wpm`);
      msg = `To pass this lesson, aim for ${need.join(" and ")}. Accuracy first; speed follows.`;
      next.textContent = "Skip to next lesson";
      next.hidden = lessonIndex >= LESSONS.length - 1;
    }
  } else if (spec.mode === "test") {
    msg = "Test finished.";
    next.textContent = "New test";
    $("btn-again").hidden = true;
  } else {
    msg = "Drill finished. Your weak keys are worked out again from all your practice.";
    next.textContent = "New drill";
  }
  $("btn-again").hidden = spec.mode === "test";
  // Passed or not a lesson: going on is the main action; otherwise trying again is.
  const goOn = spec.mode !== "lesson" || passed;
  next.classList.toggle("btn-primary", goOn);
  $("btn-again").classList.toggle("btn-primary", !goOn);
  if (!saved) msg += " Your progress couldn't be saved in this browser (storage may be full or turned off).";
  $("res-msg").textContent = msg;
  $("results").hidden = false;
  $("typing-overlay").hidden = true;
  highlightKeys($("kb-practice"), []);
  $("kb-wrap").hidden = true;
  announce(`${spec.title} finished. ${wpm} words per minute, ${acc}% accuracy, ${st.errors} error${st.errors === 1 ? "" : "s"}. ${msg}`);
  const title = $("results-title");
  title.focus({ preventScroll: true });
  title.scrollIntoView({ block: "nearest" });
}

/** @param {string} text */
function announce(text) {
  const el = $("announce");
  el.textContent = "";
  // A fresh change so screen readers read it even when the text repeats.
  setTimeout(() => (el.textContent = text), 50);
}

// ---------- Layout mismatch ----------

/** @param {KeyboardEvent} e */
function checkLayout(e) {
  if (!e.code || e.code === "Space") return;
  const expected = charForCode(layoutId(), e.code, e.shiftKey);
  if (expected === null) return;
  const plainKey = !e.shiftKey || isLetter(e.key);
  if (plainKey) samples[e.code] = e.key.toLowerCase();
  if (e.key === expected || e.key.toLowerCase() === expected.toLowerCase()) return;
  mismatches++;
  if (mismatches >= 3) showLayoutBanner();
}

function showLayoutBanner() {
  if (bannerDismissed) return;
  const lay = getLayout(layoutId());
  const found = detectLayout(samples, layoutId());
  const example = Object.entries(samples).find(([code, ch]) => charForCode(layoutId(), code, false) !== ch);
  const exampleText = example
    ? ` For example, the key shown as ${showKeyLabel(charForCode(layoutId(), example[0], false) ?? "")} typed “${example[1]}”.`
    : "";
  const switchBtn = $("btn-switch-layout");
  switchBtn.hidden = true;
  let text;
  if (found && found.id !== lay.id && found.id in LAYOUTS) {
    text = `Your system keyboard seems to be set to ${found.name}, but Keystride is teaching ${lay.name}.${exampleText} Learn ${found.name} instead, switch your system keyboard to ${lay.name}, or use key positions so Keystride follows where your fingers are.`;
    switchBtn.textContent = `Learn ${found.name} instead`;
    switchBtn.dataset.layout = found.id;
    switchBtn.hidden = false;
  } else if (found && found.id !== lay.id) {
    text = `Your system keyboard seems to be set to ${found.name}. Keystride is teaching ${lay.name}, where some letters are in other places.${exampleText} Switch your system keyboard to English (US), or use key positions: Keystride then reads which key you press and shows the ${lay.name} letter for it.`;
  } else {
    text = `The keys you press don't type the characters ${lay.name} has there.${exampleText} Your system keyboard may be set to another layout. Switch it to English (US), or use key positions so Keystride follows where your fingers are.`;
  }
  $("layout-banner-text").textContent = text;
  if ($("layout-banner").hidden) {
    $("layout-banner").hidden = false;
    announce("Your keyboard doesn't match the layout. See the message at the top of the page.");
  }
}

/** @param {string} ch */
const showKeyLabel = (ch) => (isLetter(ch) ? ch.toUpperCase() : ch);

function hideBanner() {
  $("layout-banner").hidden = true;
  samples = {};
  mismatches = 0;
}

$("btn-use-positions").addEventListener("click", () => {
  progress.settings.usePositions = true;
  save();
  hideBanner();
  input.focus();
});
$("btn-switch-layout").addEventListener("click", () => {
  const id = $("btn-switch-layout").dataset.layout;
  if (id && id in LAYOUTS) setLayout(id);
  hideBanner();
});
$("btn-dismiss-banner").addEventListener("click", () => {
  bannerDismissed = true;
  hideBanner();
});

/** Check the system layout up front where the browser can tell (Chrome, Edge). */
async function probeSystemLayout() {
  const kb = /** @type {any} */ (navigator).keyboard;
  if (!kb?.getLayoutMap) return;
  try {
    /** @type {Map<string, string>} */
    const map = await kb.getLayoutMap();
    /** @type {Record<string, string>} */
    const probe = {};
    for (const code of ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyA", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL", "Semicolon", "KeyZ", "KeyN", "KeyM"]) {
      const ch = map.get(code);
      if (ch) probe[code] = ch;
    }
    const wrong = Object.entries(probe).filter(([code, ch]) => charForCode(layoutId(), code, false) !== ch.toLowerCase());
    if (wrong.length >= 2 && !progress.settings.usePositions) {
      samples = probe;
      showLayoutBanner();
    }
  } catch {
    // Not allowed here (in a frame, say). Typing still detects a mismatch.
  }
}

// ---------- Progress ----------

function renderProgress() {
  const lay = layoutId();
  const passed = LESSONS.filter((_, i) => lessonRecord(i)?.passed).length;
  $("tile-lessons").textContent = `${passed} of ${LESSONS.length}`;
  const best = progress.history.reduce((m, h) => Math.max(m, h.wpm), 0);
  $("tile-best").textContent = `${Math.round(best)} wpm`;
  const last10 = progress.history.slice(-10);
  $("tile-acc").textContent = last10.length ? `${Math.round(last10.reduce((s, h) => s + h.accuracy, 0) / last10.length)}%` : "–";
  const s = streak(progress, new Date());
  $("tile-streak").textContent = `${s} day${s === 1 ? "" : "s"}`;
  const kb = $("kb-heat");
  renderKeyboard(kb, lay, { describe: true });
  const metricEl = /** @type {HTMLInputElement | null} */ (document.querySelector('input[name="heat"]:checked'));
  applyHeat(kb, lay, progress.keys, metricEl?.value === "speed" ? "speed" : "accuracy");
  const weak = currentWeakKeys();
  $("weakest").textContent = weak.length ? `Weakest keys: ${weak.map(showChar).join(", ")}. Try a weak keys drill on the Learn page.` : "Practise more to find your weak keys.";
  const recent = progress.history.slice(-50);
  renderLineChart($("chart-wpm"), recent.map((h) => h.wpm), { label: "Speed", unit: "wpm", min: 0, className: "chart-wpm" });
  renderLineChart($("chart-acc"), recent.map((h) => h.accuracy), {
    label: "Accuracy", unit: "%", min: Math.min(80, ...recent.map((h) => h.accuracy)), max: 100, className: "chart-acc",
  });
}

for (const r of document.querySelectorAll('input[name="heat"]')) r.addEventListener("change", renderProgress);

$("btn-export").addEventListener("click", () => {
  const blob = new Blob([exportProgress(progress)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `keystride-progress-${dayKey(new Date())}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("data-status").textContent = "Exported. The file is in your downloads.";
});

$("btn-import").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", async () => {
  const file = /** @type {HTMLInputElement} */ ($("import-file")).files?.[0];
  if (!file) return;
  try {
    const imported = importProgress(await file.text());
    progress = imported;
    save();
    $("data-status").textContent = `Imported ${imported.history.length} sessions.`;
    renderProgress();
  } catch (err) {
    $("data-status").textContent = err instanceof Error ? err.message : "Couldn't import that file.";
  } finally {
    /** @type {HTMLInputElement} */ ($("import-file")).value = "";
  }
});

$("btn-reset").addEventListener("click", () => {
  if (!confirm("Reset all progress on this device? Lessons, statistics and history will be deleted. Settings are kept.")) return;
  const settings = progress.settings;
  progress = emptyProgress();
  progress.settings = settings;
  save();
  $("data-status").textContent = "All progress was reset.";
  renderProgress();
});

// ---------- Settings ----------

function renderSettings() {
  const sel = /** @type {HTMLSelectElement} */ ($("set-layout"));
  if (!sel.options.length) {
    for (const l of Object.values(LAYOUTS)) sel.append(new Option(l.name, l.id));
  }
  sel.value = layoutId();
  /** @type {HTMLInputElement} */ ($("set-positions")).checked = progress.settings.usePositions;
  /** @type {HTMLInputElement} */ ($("set-stop")).checked = progress.settings.stopOnError;
  /** @type {HTMLInputElement} */ ($("set-keyboard")).checked = progress.settings.showKeyboard;
  /** @type {HTMLInputElement} */ ($("set-goal")).value = String(progress.settings.dailyGoal);
}

/** @param {string} id */
function setLayout(id) {
  progress.settings.layout = id;
  save();
  samples = {};
  mismatches = 0;
  renderLearn();
}

$("set-layout").addEventListener("change", () => setLayout(/** @type {HTMLSelectElement} */ ($("set-layout")).value));
$("set-positions").addEventListener("change", () => {
  progress.settings.usePositions = /** @type {HTMLInputElement} */ ($("set-positions")).checked;
  save();
});
$("set-stop").addEventListener("change", () => {
  progress.settings.stopOnError = /** @type {HTMLInputElement} */ ($("set-stop")).checked;
  save();
});
$("set-keyboard").addEventListener("change", () => {
  progress.settings.showKeyboard = /** @type {HTMLInputElement} */ ($("set-keyboard")).checked;
  save();
});
$("set-goal").addEventListener("change", () => {
  const v = Math.round(Number(/** @type {HTMLInputElement} */ ($("set-goal")).value));
  if (Number.isFinite(v) && v >= 1 && v <= 240) progress.settings.dailyGoal = v;
  save();
  renderSettings();
});
$("settings-form").addEventListener("submit", (/** @type {Event} */ e) => e.preventDefault());

// ---------- Start ----------

$("app-version").textContent = VERSION;
show("learn", { focus: false });
probeSystemLayout();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {
    // Offline use needs the service worker; the app still works online without it.
  });
}

if (DEBUG) {
  /** @type {any} */ (window).__keystride = {
    get session() { return session; },
    get progress() { return progress; },
    get spec() { return spec; },
  };
}
