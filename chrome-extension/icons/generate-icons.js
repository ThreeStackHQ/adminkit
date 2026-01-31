/**
 * PNG Icon Generator for CodeVier Meeting Recorder
 * 
 * Creates microphone/waveform icons at 16x16, 48x48, and 128x128.
 * Uses raw PNG construction with Node.js built-in zlib.
 * 
 * Run: node generate-icons.js
 */

const fs = require('fs');
const zlib = require('zlib');

// ── CRC32 Implementation ───────────────────────────────
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// ── PNG Construction ───────────────────────────────────
function createChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcVal = Buffer.alloc(4);
  crcVal.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([length, typeBytes, data, crcVal]);
}

function createPNG(width, height, pixels) {
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Raw image data with filter bytes
  const rowSize = 1 + width * 4; // filter byte + RGBA per pixel
  const raw = Buffer.alloc(height * rowSize);

  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0; // No filter
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * rowSize + 1 + x * 4;
      raw[dstIdx] = pixels[srcIdx];       // R
      raw[dstIdx + 1] = pixels[srcIdx + 1]; // G
      raw[dstIdx + 2] = pixels[srcIdx + 2]; // B
      raw[dstIdx + 3] = pixels[srcIdx + 3]; // A
    }
  }

  const compressed = zlib.deflateSync(raw);

  return Buffer.concat([
    signature,
    createChunk('IHDR', ihdr),
    createChunk('IDAT', compressed),
    createChunk('IEND', Buffer.alloc(0))
  ]);
}

// ── Drawing Helpers ────────────────────────────────────
function setPixel(pixels, width, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= width || y < 0) return;
  const idx = (y * width + x) * 4;
  if (idx < 0 || idx >= pixels.length) return;
  
  // Alpha blending
  if (a < 255 && pixels[idx + 3] > 0) {
    const srcA = a / 255;
    const dstA = pixels[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    pixels[idx] = Math.round((r * srcA + pixels[idx] * dstA * (1 - srcA)) / outA);
    pixels[idx + 1] = Math.round((g * srcA + pixels[idx + 1] * dstA * (1 - srcA)) / outA);
    pixels[idx + 2] = Math.round((b * srcA + pixels[idx + 2] * dstA * (1 - srcA)) / outA);
    pixels[idx + 3] = Math.round(outA * 255);
  } else {
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
  }
}

function fillCircle(pixels, width, height, cx, cy, radius, r, g, b, a = 255) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= radius) {
        // Anti-alias at edges
        const alpha = dist > radius - 1 ? Math.round((radius - dist) * a) : a;
        if (alpha > 0) setPixel(pixels, width, x, y, r, g, b, alpha);
      }
    }
  }
}

function fillRect(pixels, width, x1, y1, w, h, r, g, b, a = 255) {
  for (let y = y1; y < y1 + h; y++) {
    for (let x = x1; x < x1 + w; x++) {
      setPixel(pixels, width, x, y, r, g, b, a);
    }
  }
}

function fillRoundRect(pixels, width, height, x1, y1, w, h, radius, r, g, b, a = 255) {
  for (let y = y1; y < y1 + h; y++) {
    for (let x = x1; x < x1 + w; x++) {
      // Check if pixel is inside rounded rect
      let inside = false;
      const innerX1 = x1 + radius, innerX2 = x1 + w - radius;
      const innerY1 = y1 + radius, innerY2 = y1 + h - radius;

      if (x >= innerX1 && x <= innerX2) inside = true;
      else if (y >= innerY1 && y <= innerY2) inside = true;
      else {
        // Check corner circles
        const corners = [
          [innerX1, innerY1], [innerX2, innerY1],
          [innerX1, innerY2], [innerX2, innerY2]
        ];
        for (const [cx, cy] of corners) {
          const dx = x - cx, dy = y - cy;
          if (Math.sqrt(dx * dx + dy * dy) <= radius) {
            inside = true;
            break;
          }
        }
      }
      if (inside) setPixel(pixels, width, x, y, r, g, b, a);
    }
  }
}

// ── Icon Drawing ───────────────────────────────────────
// Colors
const BLUE = [59, 130, 246];  // #3B82F6
const BG = [20, 20, 20];     // #141414
const DARK_BG = [26, 26, 26]; // #1a1a1a

function drawIcon(size) {
  const pixels = new Uint8Array(size * size * 4); // RGBA

  // Fill with dark background (rounded square)
  const cornerRadius = Math.max(2, Math.round(size * 0.18));
  fillRoundRect(pixels, size, size, 0, 0, size, size, cornerRadius, BG[0], BG[1], BG[2], 255);

  // Draw waveform bars (audio level visualization style)
  const cx = Math.floor(size / 2);
  const cy = Math.floor(size / 2);

  if (size <= 16) {
    // 16x16: Simple 5-bar waveform
    const barWidth = 1;
    const gap = 1;
    const heights = [3, 5, 7, 5, 3];
    const totalWidth = heights.length * barWidth + (heights.length - 1) * gap;
    const startX = cx - Math.floor(totalWidth / 2);

    heights.forEach((h, i) => {
      const x = startX + i * (barWidth + gap);
      const y = cy - Math.floor(h / 2);
      fillRect(pixels, size, x, y, barWidth, h, BLUE[0], BLUE[1], BLUE[2]);
    });

    // Small mic circle at top
    fillCircle(pixels, size, size, cx, cy - 5, 1.5, BLUE[0], BLUE[1], BLUE[2]);

  } else if (size <= 48) {
    // 48x48: Microphone shape + waveform
    const micRadius = Math.round(size * 0.15);
    const micCenterY = Math.round(size * 0.33);
    const stemWidth = Math.round(size * 0.06);
    const stemHeight = Math.round(size * 0.15);

    // Mic head (circle)
    fillCircle(pixels, size, size, cx, micCenterY, micRadius, BLUE[0], BLUE[1], BLUE[2]);

    // Mic stem
    fillRect(pixels, size,
      cx - Math.floor(stemWidth / 2), micCenterY + micRadius - 1,
      stemWidth, stemHeight,
      BLUE[0], BLUE[1], BLUE[2]);

    // Mic base arc (simplified as horizontal line + small vertical)
    const baseY = micCenterY + micRadius + stemHeight;
    fillRect(pixels, size,
      cx - Math.round(size * 0.12), baseY,
      Math.round(size * 0.24), Math.max(2, Math.round(size * 0.04)),
      BLUE[0], BLUE[1], BLUE[2]);

    // Waveform bars below/around
    const barWidth = Math.max(2, Math.round(size * 0.05));
    const barGap = Math.max(2, Math.round(size * 0.04));
    const waveY = Math.round(size * 0.65);
    const heights = [4, 7, 10, 13, 10, 7, 4].map(h => Math.round(h * size / 48));
    const totalWidth = heights.length * barWidth + (heights.length - 1) * barGap;
    const startX = cx - Math.floor(totalWidth / 2);

    heights.forEach((h, i) => {
      const x = startX + i * (barWidth + barGap);
      const y = waveY - Math.floor(h / 2);
      fillRoundRect(pixels, size, size, x, y, barWidth, h, Math.max(1, Math.round(barWidth / 2)),
        BLUE[0], BLUE[1], BLUE[2], Math.round(255 * (0.5 + 0.5 * (h / Math.max(...heights)))));
    });

  } else {
    // 128x128: Detailed microphone with waveform
    const micRadius = Math.round(size * 0.12);
    const micCenterY = Math.round(size * 0.28);
    const stemWidth = Math.round(size * 0.05);
    const stemHeight = Math.round(size * 0.12);

    // Mic head
    fillCircle(pixels, size, size, cx, micCenterY, micRadius, BLUE[0], BLUE[1], BLUE[2]);

    // Mic body (rounded rect below head)
    fillRoundRect(pixels, size, size,
      cx - micRadius, micCenterY,
      micRadius * 2, Math.round(size * 0.1),
      Math.round(micRadius * 0.3),
      BLUE[0], BLUE[1], BLUE[2]);

    // Mic stem
    fillRect(pixels, size,
      cx - Math.floor(stemWidth / 2), micCenterY + Math.round(size * 0.1),
      stemWidth, stemHeight,
      BLUE[0], BLUE[1], BLUE[2]);

    // Mic base
    const baseY = micCenterY + Math.round(size * 0.1) + stemHeight;
    const baseW = Math.round(size * 0.2);
    fillRoundRect(pixels, size, size,
      cx - Math.floor(baseW / 2), baseY,
      baseW, Math.round(size * 0.03),
      Math.round(size * 0.015),
      BLUE[0], BLUE[1], BLUE[2]);

    // Waveform bars
    const barWidth = Math.max(3, Math.round(size * 0.035));
    const barGap = Math.max(2, Math.round(size * 0.025));
    const waveY = Math.round(size * 0.7);
    const heights = [6, 10, 15, 20, 25, 20, 15, 10, 6].map(h => Math.round(h * size / 128));
    const totalWidth = heights.length * barWidth + (heights.length - 1) * barGap;
    const startX = cx - Math.floor(totalWidth / 2);
    const maxH = Math.max(...heights);

    heights.forEach((h, i) => {
      const x = startX + i * (barWidth + barGap);
      const y = waveY - Math.floor(h / 2);
      const alpha = Math.round(255 * (0.6 + 0.4 * (h / maxH)));
      fillRoundRect(pixels, size, size, x, y, barWidth, h,
        Math.max(1, Math.floor(barWidth / 2)),
        BLUE[0], BLUE[1], BLUE[2], alpha);
    });
  }

  return pixels;
}

// ── Generate All Icons ─────────────────────────────────
const sizes = [16, 48, 128];

sizes.forEach(size => {
  const pixels = drawIcon(size);
  const png = createPNG(size, size, pixels);
  const filename = `icon${size}.png`;
  fs.writeFileSync(filename, png);
  console.log(`✓ Created ${filename} (${png.length} bytes)`);
});

console.log('\nAll icons generated successfully!');
