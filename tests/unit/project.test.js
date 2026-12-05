/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// Checks on the project itself: versions agree, headers are present, URLs are
// relative (for GitHub Pages under a sub-path), and the service worker caches
// every file the app needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/serve.mjs";

/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

/** @param {string} dir @returns {string[]} paths relative to ROOT, with / */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.name === ".git" || e.name === "node_modules" || e.name === "dist" || (e.name.startsWith(".") && e.isDirectory()) || e.name === ".cert") continue;
    if (e.isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

test("package.json, sw.js, src/version.js and the changelog have the same version", () => {
  const pkg = JSON.parse(read("package.json"));
  const sw = read("sw.js").match(/const VERSION = "([^"]+)"/)?.[1];
  const app = read("src/version.js").match(/export const VERSION = "([^"]+)"/)?.[1];
  const log = read("CHANGELOG.md").match(/^## (\S+) — \d{4}-\d{2}-\d{2}$/m)?.[1];
  assert.equal(sw, pkg.version);
  assert.equal(app, pkg.version);
  assert.equal(log, pkg.version);
});

test("package.json has no dependencies", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
});

test("every first-party source file starts with the copyright header", () => {
  const exempt = new Set(["CHANGELOG.md", "LICENSE", ".nojekyll", "package.json", "jsconfig.json", "manifest.webmanifest"]);
  const files = walk("").filter((f) => !exempt.has(f) && !f.endsWith(".png") && !f.startsWith("tests/fixtures/"));
  assert.ok(files.length > 20);
  for (const f of files) {
    const head = read(f).split("\n").slice(0, 3).join("\n");
    assert.match(head, /Keystride · © 2026 Silverlight DevTech\. All rights reserved\./, f);
  }
});

test("URLs are relative, so the app works under a sub-path", () => {
  const html = read("index.html");
  for (const m of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    assert.ok(!m[1].startsWith("/") && !/^[a-z]+:/i.test(m[1]), `absolute URL in index.html: ${m[1]}`);
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith("/"));
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), icon.src);
  }
  assert.match(read("src/app/main.js"), /serviceWorker\.register\("sw\.js"\)/);
  for (const f of walk("src")) {
    const src = read(f);
    assert.ok(!/\bfrom\s+"\//.test(src) && !/url\(\s*["']?\//.test(src), `absolute path in ${f}`);
    assert.ok(!/https?:\/\//.test(src.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "")), `network URL in ${f}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")));
});

test("the page allows only its own origin", () => {
  const csp = read("index.html").match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
  assert.match(csp, /default-src 'self'/);
  assert.ok(!/https?:|\*/.test(csp), csp);
});

test("the service worker caches every app file, and each one exists", () => {
  const sw = read("sw.js");
  const list = [...(sw.match(/const FILES = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const f of list) if (f !== "./") assert.ok(fs.existsSync(path.join(ROOT, f)), `missing ${f}`);
  const needed = [...walk("src"), ...walk("icons"), "index.html", "manifest.webmanifest"];
  for (const f of needed) assert.ok(list.includes(f), `sw.js doesn't cache ${f}`);
});
