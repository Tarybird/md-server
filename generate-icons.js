// node generate-icons.js
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function encodePNG(width, height, rgba) {
  function crc32(buf) {
    const table = [];
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c;
    }
    let crc = 0xffffffff;
    for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([t, data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, c]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // Build raw scanlines with filter byte 0
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function createIcon(size) {
  const buf = Buffer.alloc(size * size * 4, 0);
  const BG = [74, 127, 193, 255];
  const WHITE = [255, 255, 255, 255];
  const WHITE_DIM = [255, 255, 255, 200];
  const radius = Math.round(size * 0.195);

  function setPixel(x, y, color) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const i = (y * size + x) * 4;
    buf[i] = color[0]; buf[i+1] = color[1]; buf[i+2] = color[2]; buf[i+3] = color[3];
  }

  // Rounded rectangle background
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inside = false;
      if (x >= radius && x < size - radius) inside = (y >= 0 && y < size);
      else if (y >= radius && y < size - radius) inside = true;
      else {
        const cx = x < radius ? radius : size - 1 - radius;
        const cy = y < radius ? radius : size - 1 - radius;
        inside = Math.hypot(x - cx, y - cy) <= radius;
      }
      if (inside) setPixel(x, y, BG);
    }
  }

  // Draw letter "M" — using thick strokes scaled to icon size
  const s = size;
  function fillRect(x, y, w, h, color) {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        setPixel(Math.round(x) + dx, Math.round(y) + dy, color);
  }
  function fillLine(x1, y1, x2, y2, thickness, color) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const steps = Math.ceil(len * 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t, py = y1 + dy * t;
      for (let ty = -thickness/2; ty <= thickness/2; ty++)
        for (let tx = -thickness/2; tx <= thickness/2; tx++)
          setPixel(Math.round(px + tx), Math.round(py + ty), color);
    }
  }

  const mx = s * 0.18, my = s * 0.22;
  const mw = s * 0.64, mh = s * 0.52;
  const thick = Math.round(s * 0.095);

  // Left bar
  fillRect(mx, my, thick, mh, WHITE);
  // Right bar
  fillRect(mx + mw - thick, my, thick, mh, WHITE);
  // Left diagonal: top-left → center-bottom
  fillLine(mx + thick / 2, my, mx + mw / 2, my + mh * 0.6, thick, WHITE);
  // Right diagonal: top-right → center-bottom
  fillLine(mx + mw - thick / 2, my, mx + mw / 2, my + mh * 0.6, thick, WHITE);

  // Dot / tagline: small "md" text replaced by three dots
  const dotY = Math.round(s * 0.84);
  const dotR = Math.round(s * 0.035);
  const dotGap = Math.round(s * 0.1);
  const dotCx = Math.round(s / 2);
  for (const cx of [dotCx - dotGap, dotCx, dotCx + dotGap]) {
    for (let dy = -dotR; dy <= dotR; dy++)
      for (let dx = -dotR; dx <= dotR; dx++)
        if (dx*dx + dy*dy <= dotR*dotR)
          setPixel(cx + dx, dotY + dy, WHITE_DIM);
  }

  return encodePNG(size, size, buf);
}

const outDir = path.join(__dirname, 'public/icons');
[192, 512].forEach(size => {
  const png = createIcon(size);
  const out = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(out, png);
  console.log(`Created ${out} (${png.length} bytes)`);
});
