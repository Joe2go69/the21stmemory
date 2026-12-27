/**
 * Series hub tiles: portrait covers (width/height < 0.95) get
 * "topic-leaf-tile--portrait", which lays the tile out horizontally with the
 * whole art on the left and the title beside it (assets/css/main.css).
 * assets/js/topics.js carries the class over when it repaints the tree.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const cache = new Map();

function webpSize(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function ratioOf(src) {
  const s = String(src || '');
  if (/^(https?:)?\/\//.test(s)) return null;
  const rel = s.replace(/^\.?\//, '').split('?')[0];
  if (!rel) return null;
  if (cache.has(rel)) return cache.get(rel);
  let ratio = null;
  try {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const size = webpSize(buf) || pngSize(buf);
    if (size && size.h) ratio = size.w / size.h;
  } catch (_) { ratio = null; }
  cache.set(rel, ratio);
  return ratio;
}

function markPortraitTiles(html) {
  if (!html || !html.includes('topic-leaf-tile')) return html;
  const re = /<(?:a|div|span)\b[^>]*\bclass="([^"]*\btopic-leaf-tile\b[^"]*)"[^>]*>/g;
  let out = '';
  let pos = 0;
  let m;
  while ((m = re.exec(html))) {
    const cls = m[1];
    if (cls.split(/\s+/).includes('topic-leaf-tile--portrait')) continue;
    const seg = html.slice(m.index + m[0].length, m.index + m[0].length + 1500);
    const mm = /<span class="topic-leaf-tile__media([^"]*)"([^>]*)>([\s\S]*?)<\/span>\s*<span/.exec(seg);
    if (!mm || mm[1].includes('--soon')) continue;
    const art = /--tile-art:url\('([^']+)'\)/.exec(mm[2]);
    const src = /\ssrc="([^"]+)"/.exec(mm[3]);
    const p = art ? art[1] : (src ? src[1] : null);
    if (!p) continue;
    const r = ratioOf(p);
    if (r != null && r < 0.95) {
      out += html.slice(pos, m.index) + m[0].replace(cls, cls + ' topic-leaf-tile--portrait');
      pos = m.index + m[0].length;
    }
  }
  return out + html.slice(pos);
}

module.exports = { markPortraitTiles };
