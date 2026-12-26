/**
 * /favicon.ico for browsers and crawlers that ask for it directly.
 * Packs 16, 32 and 48 px PNG frames (from the 180 px apple-touch-icon badge
 * made by scripts/generate-favicon.js) into one ICO file at the site root.
 *
 * Run: node scripts/generate-favicon-ico.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'images', 'apple-touch-icon.png');
const OUT = path.join(ROOT, 'favicon.ico');
const SIZES = [16, 32, 48];

async function main() {
  const frames = [];
  for (const size of SIZES) {
    const png = await sharp(SOURCE)
      .resize(size, size, { kernel: 'lanczos3', fit: 'cover' })
      .sharpen(size <= 16 ? { sigma: 0.6 } : undefined)
      .png({ compressionLevel: 9 })
      .toBuffer();
    frames.push({ size, png });
  }
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(frames.length, 4);
  const dir = Buffer.alloc(16 * frames.length);
  let offset = 6 + dir.length;
  frames.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2); // palette
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4); // colour planes
    dir.writeUInt16LE(32, o + 6); // bits per pixel
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  fs.writeFileSync(OUT, Buffer.concat([header, dir, ...frames.map((f) => f.png)]));
  console.log('favicon.ico written (' + SIZES.join(', ') + ' px)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
