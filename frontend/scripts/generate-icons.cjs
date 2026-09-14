/**
 * generate-icons.cjs
 * Generates ResQBite PWA icons (192x192 and 512x512) as valid PNG files.
 * Uses only Node.js built-ins (zlib + Buffer) — no external image dependencies.
 *
 * Icon design: forest-green (#2D6A3F) background, ivory (#F8F4EE) rounded
 * inner square, terracotta bowl (#C56B4B) circle — matching the ResQBite
 * brand SVG favicon palette.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// ─── PNG encoder (pure Node) ─────────────────────────────────────────────────

function crc32(buf) {
  let crc = 0xffffffff;
  const table = makeCrcTable();
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

let _crcTable;
function makeCrcTable() {
  if (_crcTable) return _crcTable;
  _crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    _crcTable[n] = c;
  }
  return _crcTable;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/**
 * Draw a filled circle into an RGBA pixel buffer.
 */
function fillCircle(pixels, size, cx, cy, r, rgba) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const idx = (y * size + x) * 4;
        pixels[idx] = rgba[0];
        pixels[idx + 1] = rgba[1];
        pixels[idx + 2] = rgba[2];
        pixels[idx + 3] = rgba[3];
      }
    }
  }
}

/**
 * Draw an anti-aliased-ish rounded rectangle into an RGBA pixel buffer.
 * radius is the corner radius.
 */
function fillRoundedRect(pixels, size, x0, y0, w, h, radius, rgba) {
  const x1 = x0 + w - 1;
  const y1 = y0 + h - 1;
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      // Check corners
      let inside = true;
      const corners = [
        [x0 + radius, y0 + radius],
        [x1 - radius, y0 + radius],
        [x0 + radius, y1 - radius],
        [x1 - radius, y1 - radius],
      ];
      if (px < x0 + radius && py < y0 + radius) {
        const dx = px - corners[0][0];
        const dy = py - corners[0][1];
        inside = dx * dx + dy * dy <= radius * radius;
      } else if (px > x1 - radius && py < y0 + radius) {
        const dx = px - corners[1][0];
        const dy = py - corners[1][1];
        inside = dx * dx + dy * dy <= radius * radius;
      } else if (px < x0 + radius && py > y1 - radius) {
        const dx = px - corners[2][0];
        const dy = py - corners[2][1];
        inside = dx * dx + dy * dy <= radius * radius;
      } else if (px > x1 - radius && py > y1 - radius) {
        const dx = px - corners[3][0];
        const dy = py - corners[3][1];
        inside = dx * dx + dy * dy <= radius * radius;
      }
      if (inside) {
        const idx = (py * size + px) * 4;
        pixels[idx] = rgba[0];
        pixels[idx + 1] = rgba[1];
        pixels[idx + 2] = rgba[2];
        pixels[idx + 3] = rgba[3];
      }
    }
  }
}

/**
 * Build a PNG buffer from an RGBA pixel array.
 */
function buildPng(pixels, size) {
  const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type: RGB (we'll convert from RGBA stripping alpha below)
  // Actually use color type 6 (RGBA) for proper transparency support
  ihdr[9] = 6;
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Raw image data with filter byte per scanline
  const rawLines = [];
  for (let y = 0; y < size; y++) {
    rawLines.push(0); // filter type None
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      rawLines.push(pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3]);
    }
  }
  const rawBuf = Buffer.from(rawLines);
  const compressed = zlib.deflateSync(rawBuf, { level: 9 });

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Generate the ResQBite icon at a given size.
 *
 * Design:
 *  - Full background: forest green  #2D6A3F
 *  - Rounded inner card: ivory      #F8F4EE  (80% of size, centered, radius 14%)
 *  - Bowl circle: terracotta        #C56B4B  (centered, r ≈ 28% of size)
 *  - Small leaf circle: forest green #2D6A3F (top-left offset, r ≈ 12%)
 */
function generateIcon(size, maskable = false) {
  const pixels = new Uint8Array(size * size * 4);

  const green = [...hexToRgb("#2D6A3F"), 255];
  const ivory = [...hexToRgb("#F8F4EE"), 255];
  const terracotta = [...hexToRgb("#C56B4B"), 255];
  const gold = [...hexToRgb("#C9973A"), 255];

  // 1. Fill entire background with green
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = green[0];
    pixels[i + 1] = green[1];
    pixels[i + 2] = green[2];
    pixels[i + 3] = 255;
  }

  if (maskable) {
    // Maskable: keep full bleed green background, draw centered bowl
    const cx = Math.floor(size / 2);
    const cy = Math.floor(size / 2);
    // Ivory circle backdrop
    fillCircle(pixels, size, cx, cy, Math.floor(size * 0.38), ivory);
    // Terracotta bowl
    fillCircle(pixels, size, cx, Math.floor(cy + size * 0.04), Math.floor(size * 0.22), terracotta);
    // Gold accent dot
    fillCircle(pixels, size, cx, Math.floor(cy - size * 0.04), Math.floor(size * 0.06), gold);
    // Leaf top-left
    fillCircle(pixels, size, Math.floor(cx - size * 0.16), Math.floor(cy - size * 0.18), Math.floor(size * 0.09), green);
  } else {
    // Standard icon: rounded card on green bg
    const pad = Math.floor(size * 0.1);
    const cardSize = size - pad * 2;
    const radius = Math.floor(size * 0.14);
    fillRoundedRect(pixels, size, pad, pad, cardSize, cardSize, radius, ivory);

    const cx = Math.floor(size / 2);
    const cy = Math.floor(size / 2);

    // Terracotta bowl circle
    fillCircle(pixels, size, cx, Math.floor(cy + size * 0.05), Math.floor(size * 0.22), terracotta);
    // Gold grain/steam dot at top of bowl
    fillCircle(pixels, size, cx, Math.floor(cy - size * 0.04), Math.floor(size * 0.055), gold);
    // Green leaf circle (upper-left of center)
    fillCircle(
      pixels, size,
      Math.floor(cx - size * 0.15), Math.floor(cy - size * 0.15),
      Math.floor(size * 0.09),
      green
    );
  }

  return buildPng(pixels, size);
}

// ─── Write files ─────────────────────────────────────────────────────────────

const outDir = path.resolve(__dirname, "../public");

const icons = [
  { size: 192, name: "pwa-192x192.png", maskable: false },
  { size: 512, name: "pwa-512x512.png", maskable: false },
  { size: 512, name: "pwa-512x512-maskable.png", maskable: true },
  { size: 180, name: "apple-touch-icon.png", maskable: false },
];

for (const { size, name, maskable } of icons) {
  const buf = generateIcon(size, maskable);
  const outPath = path.join(outDir, name);
  fs.writeFileSync(outPath, buf);
  console.log(`✓  ${name}  (${size}x${size}, ${buf.length} bytes)`);
}

console.log("\nAll icons written to public/");
