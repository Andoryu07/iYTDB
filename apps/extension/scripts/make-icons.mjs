// Renders the iYTDB icons (indigo rounded square, white play symbol and an
// amber "resume" progress bar) as PNG files without any image dependencies.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
// The extension and the installable app share the same artwork.
const targets = [
  { dir: join(here, "..", "static", "icons"), sizes: [16, 32, 48, 128] },
  { dir: join(here, "..", "..", "app", "public", "icons"), sizes: [16, 32, 48, 192, 512] },
];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y, size);
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Signed distance helpers in unit space (0..1).
const roundedRect = (x, y, r) => {
  const qx = Math.abs(x - 0.5) - (0.5 - r);
  const qy = Math.abs(y - 0.5) - (0.5 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const triangle = (x, y) => {
  // Play triangle pointing right, centred slightly right of middle.
  const ax = 0.38, ay = 0.2, bx = 0.38, by = 0.6, cx = 0.7, cy = 0.4;
  const edge = (px, py, x1, y1, x2, y2) => {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    return ((px - x1) * dy - (py - y1) * dx) / len;
  };
  // Positive inside for this winding, so negate to get a signed distance.
  return -Math.min(edge(x, y, ax, ay, bx, by), edge(x, y, bx, by, cx, cy), edge(x, y, cx, cy, ax, ay));
};

const BG = [67, 56, 202];
const FG = [255, 255, 255];
const TRACK = [129, 140, 248];
const BAR = [251, 191, 36];

function colourAt(x, y) {
  if (roundedRect(x, y, 0.22) > 0) return null;
  if (triangle(x, y) <= 0) return FG;
  if (y >= 0.72 && y <= 0.8 && x >= 0.18 && x <= 0.82) return x <= 0.58 ? BAR : TRACK;
  return BG;
}

function pixel(px, py, size) {
  const samples = 4;
  let r = 0, g = 0, b = 0, hits = 0;
  for (let sy = 0; sy < samples; sy++) {
    for (let sx = 0; sx < samples; sx++) {
      const c = colourAt((px + (sx + 0.5) / samples) / size, (py + (sy + 0.5) / samples) / size);
      if (!c) continue;
      hits++;
      r += c[0];
      g += c[1];
      b += c[2];
    }
  }
  if (hits === 0) return [0, 0, 0, 0];
  return [Math.round(r / hits), Math.round(g / hits), Math.round(b / hits), Math.round((hits / samples ** 2) * 255)];
}

for (const { dir, sizes } of targets) {
  mkdirSync(dir, { recursive: true });
  for (const size of sizes) writeFileSync(join(dir, `icon-${size}.png`), png(size, pixel));
  console.log(`Icons written to ${dir}`);
}
