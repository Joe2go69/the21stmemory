#!/usr/bin/env node
/**
 * Fix srcset width descriptors in built HTML (Phase 4 polish, Dec 2026).
 *
 * Several generators label originals with a nominal width (1400w, 1152w), but
 * originals range from about 800 to 2752px. Browsers pick candidates by these
 * numbers, so each local .webp candidate is relabelled with its real pixel
 * width (read from the file header), and duplicate widths keep the later
 * candidate (the original). Remote URLs and srcsets without w descriptors are
 * left alone. Runs last in `npm run build` so every generator's output stays
 * correct. `--check` reports drift and exits 1 without writing.
 */
const fs = require('fs');
const path = require('path');
const { imageWidth } = require('./lib/image-variants');

const ROOT = path.join(__dirname, '..');
const CHECK = process.argv.includes('--check');
const SKIP = new Set(['node_modules', '.git', 'images', 'data', 'scripts', '.github', '.grok']);

function walk(dir, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function fixSrcset(set, file) {
  const cands = set.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [u, d] = s.split(/\s+/);
    return { u, d };
  });
  if (!cands.length || !cands.every((c) => c.d && /^\d+w$/.test(c.d))) return null;
  let changed = false;
  const res = [];
  for (const c of cands) {
    if (/^(https?:)?\/\//.test(c.u)) return null;
    let p = decodeURIComponent(c.u.replace(/&amp;/g, '&')).replace(/[?#].*$/, '');
    p = p.startsWith('/') ? p.slice(1) : path.relative(ROOT, path.resolve(path.dirname(file), p));
    const w = imageWidth(p);
    const stated = parseInt(c.d, 10);
    if (!w) { res.push({ u: c.u, w: stated }); continue; }
    if (w !== stated) changed = true;
    res.push({ u: c.u, w });
  }
  const byW = new Map();
  for (const r of res) { byW.delete(r.w); byW.set(r.w, r.u); }
  if (byW.size !== res.length) changed = true;
  if (!changed) return null;
  return [...byW.entries()].sort((a, b) => a[0] - b[0]).map(([w, u]) => `${u} ${w}w`).join(', ');
}

let files = 0;
let sets = 0;
for (const file of walk(ROOT, [])) {
  const html = fs.readFileSync(file, 'utf8');
  let n = 0;
  const out = html.replace(/([\s-]srcset=")([^"]+)(")/g, (all, a, set, c) => {
    const fixed = fixSrcset(set, file);
    if (fixed == null) return all;
    n++;
    return a + fixed + c;
  });
  if (!n) continue;
  files++;
  sets += n;
  if (!CHECK) fs.writeFileSync(file, out);
}
if (CHECK && sets) {
  console.error(`fix-srcset-widths: ${sets} srcset(s) in ${files} file(s) need real width descriptors`);
  process.exit(1);
}
console.log(`fix-srcset-widths: ${sets} srcset(s) in ${files} file(s) ${CHECK ? 'need fixing' : 'corrected'}`);
