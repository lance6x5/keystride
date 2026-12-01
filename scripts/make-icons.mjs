/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// Draw the PNG app icons (same design as icons/icon.svg) with Node built-ins.
//   node scripts/make-icons.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT } from "./serve.mjs";

const BRAND = [0x0e, 0x7c, 0x86];
const WHITE = [0xff, 0xff, 0xff];

/** Inside a rounded rectangle? @param {number} x @param {number} y @param {number[]} r [x, y, w, h, radius] */
function inRound(x, y, [rx, ry, w, h, rad]) {
  if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
  const cx = Math.min(Math.max(x, rx + rad), rx + w - rad);
  const cy = Math.min(Math.max(y, ry + rad), ry + h - rad);
  return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
}

/**
 * @param {number} size
 * @param {boolean} maskable full-bleed background, artwork inside the safe zone
 */
function draw(size, maskable) {
  const S = 4; // supersampling per axis
  const px = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.72 : 1; // artwork, in the 512 design
  const off = (512 - 512 * scale) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const X = ((x + (sx + 0.5) / S) / size) * 512;
          const Y = ((y + (sy + 0.5) / S) / size) * 512;
          const u = (X - off) / scale;
          const v = (Y - off) / scale;
          let c = null;
          if (maskable || inRound(X, Y, [0, 0, 512, 512, 112])) c = BRAND;
          if (inRound(u, v, [120, 150, 272, 212, 44])) c = WHITE;
          if (inRound(u, v, [206, 296, 100, 20, 10])) c = BRAND;
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
        }
      }
      const n = S * S;
      const i = (y * size + x) * 4;
      const cov = a / 255;
      px[i] = cov ? Math.round(r / cov) : 0;
      px[i + 1] = cov ? Math.round(g / cov) : 0;
      px[i + 2] = cov ? Math.round(b / cov) : 0;
      px[i + 3] = Math.round(a / n);
    }
  }
  return png(size, size, px);
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
/** @param {Buffer} buf */
function crc32(buf) {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
/** @param {string} type @param {Buffer} data */
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** @param {number} w @param {number} h @param {Buffer} rgba */
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const out = path.join(ROOT, "icons");
fs.mkdirSync(out, { recursive: true });
for (const [name, size, maskable] of /** @type {[string, number, boolean][]} */ ([
  ["icon-180.png", 180, true], ["icon-192.png", 192, false], ["icon-512.png", 512, false], ["icon-maskable-512.png", 512, true],
])) {
  fs.writeFileSync(path.join(out, name), draw(size, maskable));
  console.log(`icons/${name}`);
}
