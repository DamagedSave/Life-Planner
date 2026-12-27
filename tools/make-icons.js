// tools/make-icons.js — draws the app icons as PNG files. No extra packages needed.
// The icon is a mini hub wheel: a glowing orange centre with 6 orange nodes on a black tile.
// Run from the Life Planner folder:   node tools/make-icons.js

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [9, 9, 11];
const ORANGE = [255, 122, 26];
const ORANGE_LIGHT = [255, 176, 103];
const ORANGE_DARK = [194, 74, 0];
const SPOKE = [110, 74, 42];

const NODES = 6;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const over = (dst, src, alpha) => mix(dst, src, clamp(alpha, 0, 1));

// Colour at a point (x, y). Icon units: -1..1, centre at 0,0.
function sceneColor(x, y) {
  let c = BG;
  const d = Math.hypot(x, y);

  // Soft orange halo behind the hub.
  if (d < 0.34) {
    const t = 1 - d / 0.34;
    c = over(c, ORANGE, 0.45 * t * t);
  }

  // Six spokes from the hub to the nodes.
  const startR = 0.17;
  const nodeR = 0.325;
  const endR = nodeR - 0.075;
  for (let i = 0; i < NODES; i += 1) {
    const a = ((-90 + (360 / NODES) * i) * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const along = x * ux + y * uy;
    if (along >= startR && along <= endR) {
      const perp = Math.abs(x * -uy + y * ux);
      if (perp < 0.014) c = over(c, SPOKE, 0.9);
    }
  }

  // Orange nodes, each with a soft glow.
  for (let i = 0; i < NODES; i += 1) {
    const a = ((-90 + (360 / NODES) * i) * Math.PI) / 180;
    const nx = Math.cos(a) * nodeR;
    const ny = Math.sin(a) * nodeR;
    const nd = Math.hypot(x - nx, y - ny);
    if (nd < 0.105) {
      const t = 1 - nd / 0.105;
      c = over(c, ORANGE, 0.35 * t * t);
    }
    if (nd < 0.058) c = over(c, ORANGE, 1);
  }

  // Hub: glowing orange centre, lighter at the top-left.
  const hubR = 0.172;
  if (d < hubR) {
    const g = clamp(Math.hypot(x + 0.07, y + 0.08) / (hubR * 1.75), 0, 1);
    let hub = mix(ORANGE_LIGHT, ORANGE, clamp(g * 1.6, 0, 1));
    hub = mix(hub, ORANGE_DARK, clamp((g - 0.62) / 0.38, 0, 1));
    c = over(c, hub, 1);
  }

  return c;
}

// Renders one icon to RGBA pixels, with supersampling for smooth edges.
function render(size, supersample = 3) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = supersample * supersample;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const x = ((px + (sx + 0.5) / supersample) / size) * 2 - 1;
          const y = ((py + (sy + 0.5) / supersample) / size) * 2 - 1;
          const c = sceneColor(x, y);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const i = (py * size + px) * 4;
      rgba[i] = Math.round(r / samples);
      rgba[i + 1] = Math.round(g / samples);
      rgba[i + 2] = Math.round(b / samples);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

/* ---------- Tiny PNG writer (RGBA, 8-bit, no interlace) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Write the icon files ---------- */

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const jobs = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
  ['apple-touch-icon.png', 180],
];

for (const [name, size] of jobs) {
  const png = encodePng(size, render(size));
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`wrote icons/${name} (${size}x${size}, ${png.length} bytes)`);
}
