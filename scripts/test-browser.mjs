/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// Browser tests without npm: launches the installed Chrome or Edge headless,
// drives it over the DevTools Protocol with Node's built-in WebSocket, and
// runs the suites in tests/browser/. The app is served under /keystride/,
// the way GitHub Pages serves it.
//   node scripts/test-browser.mjs
// Set CHROME_PATH to use a specific browser.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "./serve.mjs";
import typingSuite from "../tests/browser/typing.e2e.mjs";

const BASE_PATH = "/keystride/";
const TIMEOUT_MS = 60_000;

const SUITES = [
  // A page that runs its own tests and sets window.__testResults.
  { name: "keyboard and chart", url: "tests/browser/ui.html" },
  // The app, driven from here with real key events. It ends by stopping the
  // server and checking the app still loads from the service worker.
  { name: "typing a lesson, tests, settings and offline", url: "index.html?debug=1", drive: typingSuite },
];

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(/** @type {string} */ (p)));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  return /** @type {string} */ (found);
}

export class Cdp {
  /** @param {string} wsUrl */
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    return new Cdp(ws);
  }
  /** @param {WebSocket} ws */
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void }>} */
    this.pending = new Map();
    /** @type {((msg: any) => void)[]} */
    this.listeners = [];
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = /** @type {any} */ (this.pending.get(msg.id));
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else {
        for (const l of this.listeners) l(msg);
      }
    });
  }
  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  /** @param {string} expression */
  async evaluate(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  close() {
    this.ws.close();
  }
}

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = await startServer({ port: 0, base: BASE_PATH });
  let serverUp = true;
  const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
  const origin = `http://127.0.0.1:${port}`;
  const base = `${origin}${BASE_PATH}`;

  // A throwaway browser profile outside the project, removed afterwards.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "keystride-test-"));
  const browserPath = findBrowser();
  const browser = spawn(
    browserPath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-sync",
      "--disable-background-networking",
      "--disable-component-update",
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Browser didn't start")), TIMEOUT_MS);
    browser.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    browser.once("exit", (code) => reject(new Error(`Browser exited (${code})`)));
  });
  const debugPort = new URL(wsUrl).port;

  let failed = 0;
  let passed = 0;
  try {
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const page = targets.find((/** @type {any} */ t) => t.type === "page");
    const cdp = await Cdp.connect(page.webSocketDebuggerUrl);
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    /** @type {string[]} */
    const problems = [];
    cdp.listeners.push((msg) => {
      if (msg.method === "Runtime.exceptionThrown") problems.push(`exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
      if (msg.method === "Runtime.consoleAPICalled" && (msg.params.type === "error" || msg.params.type === "warning")) {
        problems.push(`console ${msg.params.type}: ${msg.params.args.map((/** @type {any} */ a) => a.value ?? a.description).join(" ")}`);
      }
      if (msg.method === "Network.requestWillBeSent") {
        const url = String(msg.params.request.url);
        if (!url.startsWith(origin + "/") && !/^(data|blob|about|chrome-extension):/.test(url)) problems.push(`request to another origin: ${url}`);
      }
      if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) {
        problems.push(`HTTP ${msg.params.response.status}: ${msg.params.response.url}`);
      }
      if (msg.method === "Network.loadingFailed" && serverUp && !msg.params.canceled) {
        problems.push(`request failed: ${msg.params.errorText}`);
      }
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") problems.push(`log: ${msg.params.entry.text}`);
    });
    await cdp.send("Log.enable");

    /** @param {string} url */
    const navigate = async (url) => {
      await cdp.send("Page.navigate", { url });
      await waitLoaded(url);
    };
    /** @param {string} url */
    const waitLoaded = async (url) => {
      const deadline = Date.now() + TIMEOUT_MS;
      const loaded = `document.readyState === "complete" && location.href === ${JSON.stringify(url)}`;
      while (!(await cdp.evaluate(loaded).catch(() => false))) {
        if (Date.now() > deadline) throw new Error(`page didn't load: ${url}`);
        await sleep(100);
      }
    };
    const stopServer = async () => {
      serverUp = false;
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      return fetch(base).then(() => false, () => true);
    };

    console.log(`Browser: ${browserPath}`);
    console.log(`Serving at ${base}`);
    for (const suite of SUITES) {
      problems.length = 0;
      /** @type {{ name: string, ok: boolean, detail?: string }[]} */
      let results;
      try {
        await navigate(base + suite.url);
        if (suite.drive) {
          results = await suite.drive({ cdp, base, navigate, waitLoaded, stopServer, sleep });
        } else {
          const deadline = Date.now() + TIMEOUT_MS;
          while (!(results = await cdp.evaluate("window.__testResults"))) {
            if (Date.now() > deadline) throw new Error("timed out");
            await sleep(100);
          }
        }
      } catch (err) {
        results = [{ name: "suite ran to the end", ok: false, detail: err instanceof Error ? err.stack ?? err.message : String(err) }];
      }
      console.log(`\n${suite.name}`);
      for (const r of results) {
        console.log(`  ${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
        r.ok ? passed++ : failed++;
      }
      const ok = problems.length === 0;
      console.log(`  ${ok ? "ok  " : "FAIL"} no 404s, failed requests, other origins or console errors`);
      ok ? passed++ : failed++;
      for (const p of problems) console.log(`       ${p}`);
    }
    cdp.close();
  } finally {
    const exited = new Promise((r) => browser.once("exit", r));
    browser.kill();
    if (serverUp) {
      server.closeAllConnections();
      server.close();
    }
    await Promise.race([exited, sleep(5000)]);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
