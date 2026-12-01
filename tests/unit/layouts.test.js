/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUTS, ROWS, charForCode, detectLayout, fingerForChar, fingerForCode, keyForChar, shiftKeyFor } from "../../src/core/layouts.js";

test("home-row fingers on QWERTY", () => {
  const expect = { a: "l-pinky", s: "l-ring", d: "l-middle", f: "l-index", g: "l-index", h: "r-index", j: "r-index", k: "r-middle", l: "r-ring", ";": "r-pinky", " ": "thumb" };
  for (const [ch, finger] of Object.entries(expect)) assert.equal(fingerForChar("qwerty", ch), finger, ch);
});

test("top and bottom rows on QWERTY", () => {
  const expect = { q: "l-pinky", w: "l-ring", e: "l-middle", r: "l-index", t: "l-index", y: "r-index", u: "r-index", i: "r-middle", o: "r-ring", p: "r-pinky", z: "l-pinky", c: "l-middle", b: "l-index", n: "r-index", m: "r-index", ",": "r-middle", ".": "r-ring", "/": "r-pinky", "5": "l-index", "6": "r-index" };
  for (const [ch, finger] of Object.entries(expect)) assert.equal(fingerForChar("qwerty", ch), finger, ch);
});

test("every key on the keyboard has a finger", () => {
  for (const code of ROWS.flat()) assert.ok(fingerForCode(code), code);
});

test("fingers follow the physical key, so Dvorak and Colemak home rows use home-row fingers", () => {
  assert.equal(fingerForChar("dvorak", "u"), "l-index"); // where QWERTY has F
  assert.equal(fingerForChar("dvorak", "s"), "r-pinky");
  assert.equal(fingerForChar("colemak", "t"), "l-index");
  assert.equal(fingerForChar("colemak", "o"), "r-pinky");
});

test("each layout types every letter and digit exactly once", () => {
  for (const layout of Object.values(LAYOUTS)) {
    const plain = Object.values(layout.map).map(([p]) => p);
    for (const ch of "abcdefghijklmnopqrstuvwxyz0123456789") {
      assert.equal(plain.filter((p) => p === ch).length, 1, `${layout.id} ${ch}`);
    }
  }
});

test("capitals and shifted symbols need Shift, held with the other hand", () => {
  assert.deepEqual(keyForChar("qwerty", "A"), { code: "KeyA", shift: true });
  assert.deepEqual(keyForChar("qwerty", "?"), { code: "Slash", shift: true });
  assert.deepEqual(keyForChar("qwerty", "a"), { code: "KeyA", shift: false });
  assert.equal(shiftKeyFor("KeyA"), "ShiftRight");
  assert.equal(shiftKeyFor("KeyJ"), "ShiftLeft");
  assert.equal(charForCode("dvorak", "KeyQ", false), "'");
  assert.equal(charForCode("colemak", "KeyK", true), "E");
  assert.equal(keyForChar("qwerty", "é"), null);
});

test("detects AZERTY, QWERTZ and Dvorak from keys pressed", () => {
  assert.equal(detectLayout({ KeyQ: "a", KeyW: "z", KeyA: "q", KeyF: "f" }, "qwerty")?.id, "azerty");
  assert.equal(detectLayout({ KeyY: "z", KeyZ: "y", KeyF: "f" }, "qwerty")?.id, "qwertz");
  assert.equal(detectLayout({ KeyS: "o", KeyD: "e", KeyF: "u", KeyJ: "h" }, "qwerty")?.id, "dvorak");
  assert.equal(detectLayout({ KeyS: "s", KeyD: "d" }, "qwerty")?.id, "qwerty");
  // Keys that are the same everywhere don't override the chosen layout.
  assert.equal(detectLayout({ KeyA: "a" }, "colemak")?.id, "colemak");
  assert.equal(detectLayout({}, "qwerty"), null);
});
