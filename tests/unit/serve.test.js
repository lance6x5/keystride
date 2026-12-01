/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBase, startServer } from "../../scripts/serve.mjs";

test("normalizeBase", () => {
  assert.equal(normalizeBase(undefined), "/");
  assert.equal(normalizeBase("keystride"), "/keystride/");
  assert.equal(normalizeBase("/keystride"), "/keystride/");
  assert.equal(normalizeBase("/a/b/"), "/a/b/");
});

test("serves the app under a sub-path and nothing outside it", async () => {
  const server = await startServer({ port: 0, base: "/keystride/" });
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  /** @param {string} p */
  const at = (p) => fetch(`http://127.0.0.1:${port}${p}`, { redirect: "manual" });
  try {
    const page = await at("/keystride/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<title>Keystride/);
    assert.equal((await at("/keystride/sw.js")).status, 200);
    const redirect = await at("/keystride");
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get("location"), "/keystride/");
    assert.equal((await at("/")).status, 301);
    assert.equal((await at("/index.html")).status, 404);
    assert.equal((await at("/keystride/.git/config")).status, 404);
    assert.equal((await at("/keystride/%2e%2e/package.json")).status, 404);
  } finally {
    server.close();
  }
});
