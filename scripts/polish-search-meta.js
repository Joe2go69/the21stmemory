/**
 * Search-result polish (PR 3). Idempotent; run at the end of scripts/polish-seo.js.
 *
 * - Meta descriptions (name, og, twitter) on dive, quiz and comic pages drop the
 *   " — from the 21st Memory archive." suffix and are trimmed to 155 characters
 *   or fewer, preferably at a sentence end. Visible page text is not changed.
 * - Dive pages whose <title> is shared with another dive page get the series
 *   name, e.g. "Amnesia Vortex · Alice | 21st Memory". Master Mind Map titles stay.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SERIES_SHORT = { alice: 'Alice', breakdown: 'Breakdown', ascension: 'Ascension', revelations: 'Revelations', 'special-requests': 'Special Requests' };
const LIMIT = 155;

const unescape = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function shorten(desc) {
  let d = unescape(desc).replace(/\s*—\s*from the 21st Memory archive\.?\s*$/i, '').trim();
  if (d.length <= LIMIT) return d;
  const window = d.slice(0, LIMIT + 1);
  let cut = -1;
  const sentence = /[.!?](?=\s|$)/g;
  let m;
  while ((m = sentence.exec(window))) if (m.index + 1 <= LIMIT) cut = m.index + 1;
  if (cut >= 70) return d.slice(0, cut).trim();
  const clause = Math.max(window.lastIndexOf('; '), window.lastIndexOf(': '), window.lastIndexOf(', '), window.lastIndexOf(' — '));
  if (clause >= 90) return d.slice(0, clause).replace(/[,;:—\s]+$/, '') + '…';
  const space = d.slice(0, LIMIT - 1).lastIndexOf(' ');
  return d.slice(0, space > 0 ? space : LIMIT - 1).replace(/[,;:—\s]+$/, '') + '…';
}

function listPages() {
  const out = [];
  for (const dir of ['dive', 'quiz']) {
    const base = path.join(ROOT, dir);
    if (!fs.existsSync(base)) continue;
    for (const s of fs.readdirSync(base)) {
      const sd = path.join(base, s);
      if (!fs.statSync(sd).isDirectory()) continue;
      for (const f of fs.readdirSync(sd)) if (f.endsWith('.html')) out.push({ rel: `${dir}/${s}/${f}`, kind: dir, series: s });
    }
  }
  const comics = path.join(ROOT, 'comics');
  if (fs.existsSync(comics)) for (const f of fs.readdirSync(comics)) if (f.endsWith('.html') && f !== 'index.html') out.push({ rel: `comics/${f}`, kind: 'comic' });
  return out;
}

function polishDescriptions(html) {
  return html.replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")([^"]*)(">)/g,
    (all, open, value, close) => open + attr(shorten(value)) + close);
}

function run() {
  const pages = listPages();
  // Duplicate dive titles (compare the base title without any series tag).
  const groups = new Map();
  for (const p of pages.filter((p) => p.kind === 'dive' && SERIES_SHORT[p.series])) {
    const html = fs.readFileSync(path.join(ROOT, p.rel), 'utf8');
    const m = /<title>([^<]*?)(?: · [^|<]+?)? \| 21st Memory<\/title>/.exec(html);
    if (!m) continue;
    p.base = m[1].trim();
    const key = p.base.toLowerCase();
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  let changed = 0;
  for (const p of pages) {
    const file = path.join(ROOT, p.rel);
    const before = fs.readFileSync(file, 'utf8');
    let html = polishDescriptions(before);
    if (p.base && (groups.get(p.base.toLowerCase()) || 0) > 1) {
      const label = `${p.base} · ${SERIES_SHORT[p.series]} | 21st Memory`;
      html = html.replace(/<title>[^<]*<\/title>/, `<title>${label}</title>`);
      html = html.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(">)/g, `$1${attr(unescape(label))}$2`);
    }
    if (html !== before) { fs.writeFileSync(file, html, 'utf8'); changed += 1; }
  }
  return changed;
}

if (require.main === module) console.log(`polish-search-meta: ${run()} file(s) updated`);
module.exports = { run, shorten };
