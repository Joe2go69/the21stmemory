/**
 * Sitemap generator — every indexable public page, once, with its real
 * last-changed date from git.
 *
 * Full rebuild:  node scripts/generate-sitemap.js   (part of npm run build)
 * Install hook:  patchSitemap([...])  — rebuilds the whole file the same way,
 *                so an install can never append a duplicate URL.
 *
 * Which pages: every .html file in the site (root pages, hubs, series, dives,
 * quizzes, comics, listen/radio/news…) except 404.html, files or folders that
 * start with "_" (templates), pages marked noindex (coming-soon dives,
 * topics.html, shop.html…), meta-refresh redirect shells, and pages whose
 * canonical points somewhere else.
 *
 * lastmod is the last real change from git history (scripts/lib/git-dates.js):
 *   - dive pages: the topic's content file data/{source}-topics/{id}.json
 *   - quiz pages: the quiz data file data/quizzes/{source}/{id}.json
 *   - other pages: the HTML file itself
 * A menu/footer rebuild therefore does not restamp every topic as "today".
 * The build fails if the result has a duplicate URL or invalid XML.
 */
const fs = require('fs');
const path = require('path');

const { lastChanged } = require('./lib/git-dates');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://21stmemory.com';
const OUT_PATH = path.join(ROOT, 'sitemap.xml');
const SKIP_TOP_DIRS = new Set(['node_modules', 'scripts', 'assets', 'images', 'data', 'books']);
const EXCLUDE = new Set(['404.html']);

function escapeXml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function urlEntry(loc, priority, changefreq, lastmod) {
  return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

/** '/listen/index.html', 'listen/index.html', '/listen' -> '/listen/' */
function normalizePath(p) {
  let clean = '/' + String(p || '').split(/[?#]/)[0].replace(/\\/g, '/').replace(/^\/+/, '');
  clean = clean.replace(/\/index\.html$/, '/');
  if (clean !== '/' && !/\.[a-z0-9]+$/i.test(clean) && !clean.endsWith('/')) clean += '/';
  return clean;
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.') || name.startsWith('_')) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (dir === ROOT && SKIP_TOP_DIRS.has(name)) continue;
      walk(full, out);
    } else if (name.endsWith('.html')) {
      out.push(path.relative(ROOT, full).split(path.sep).join('/'));
    }
  }
  return out;
}

function isIndexable(rel, html) {
  if (EXCLUDE.has(rel)) return false;
  if (/<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) return false;
  if (/<meta[^>]+http-equiv=["']refresh["']/i.test(html)) return false;
  const canonical = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(html);
  if (canonical) {
    const href = canonical[1];
    if (!href.startsWith(BASE_URL + '/')) return false;
    if (normalizePath(href.slice(BASE_URL.length)) !== normalizePath(rel)) return false;
  }
  return true;
}

/** The file whose last change best describes when this page's content changed. */
function contentFileFor(rel) {
  let m = /^dive\/([a-z0-9-]+)\/([a-z0-9-]+)\.html$/i.exec(rel);
  if (m) {
    const data = path.join(ROOT, 'data', m[1] + '-topics', m[2] + '.json');
    if (fs.existsSync(data)) return data;
  }
  m = /^quiz\/([a-z0-9-]+)\/([a-z0-9-]+)\.html$/i.exec(rel);
  if (m) {
    const data = path.join(ROOT, 'data', 'quizzes', m[1], m[2] + '.json');
    if (fs.existsSync(data)) return data;
  }
  return path.join(ROOT, rel);
}

const PRIORITY = [
  [/^\/$/, '1.0', 'weekly'],
  [/^\/codex\.html$/, '0.95', 'weekly'],
  [/^\/quizzes\.html$/, '0.92', 'weekly'],
  [/^\/(network\.html|listen\/)$/, '0.9', 'weekly'],
  [/^\/series-[a-z0-9-]+\.html$/, '0.88', 'weekly'],
  [/^\/(books\.html|comics\/|radio\/|news\/)$/, '0.88', 'weekly'],
  [/^\/source\.html$/, '0.86', 'monthly'],
  [/^\/support\.html$/, '0.85', 'monthly'],
  [/^\/mega-breakdown\.html$/, '0.84', 'monthly'],
  [/^\/dive\//, '0.8', 'monthly'],
  [/^\/quiz\//, '0.75', 'monthly'],
  [/^\/comics\/.+\.html$/, '0.7', 'monthly'],
  [/^\/privacy\.html$/, '0.4', 'yearly']
];

function rank(urlPath) {
  for (const [re, priority, changefreq] of PRIORITY) if (re.test(urlPath)) return { priority, changefreq };
  return { priority: '0.6', changefreq: 'monthly' };
}

function sortKey(urlPath) {
  // Home, hubs, series, dives, quizzes, comics — each group alphabetical.
  let group = 5;
  if (urlPath === '/') group = 0;
  else if (urlPath.startsWith('/series-')) group = 2;
  else if (/^\/[^/]+\.html$/.test(urlPath) || /^\/[a-z0-9-]+\/$/.test(urlPath)) group = 1;
  else if (urlPath.startsWith('/dive/')) group = 3;
  else if (urlPath.startsWith('/quiz/')) group = 4;
  return group + ' ' + urlPath;
}

function collectEntries() {
  const seen = new Map();
  for (const rel of walk(ROOT)) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (!isIndexable(rel, html)) continue;
    const urlPath = normalizePath(rel);
    if (seen.has(urlPath)) continue;
    seen.set(urlPath, { path: urlPath, rel, ...rank(urlPath) });
  }
  return [...seen.values()].sort((a, b) => sortKey(a.path).localeCompare(sortKey(b.path)));
}

function locsOf(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

function generateSitemap() {
  const entries = collectEntries();
  const body = entries
    .map((e) => urlEntry(BASE_URL + e.path, e.priority, e.changefreq, lastChanged(contentFileFor(e.rel))))
    .join('\n\n');
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';

  const locs = locsOf(xml);
  const dupes = locs.filter((l, i) => locs.indexOf(l) !== i);
  const invalid = locs.filter((loc) => /&(?!amp;|lt;|gt;|quot;|apos;)/.test(loc));
  const badDates = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].filter((m) => !/^\d{4}-\d{2}-\d{2}$/.test(m[1]));
  if (dupes.length || invalid.length || badDates.length) {
    console.error('Sitemap check failed: ' + dupes.length + ' duplicate URL(s), ' + invalid.length + ' unescaped <loc>, ' + badDates.length + ' bad <lastmod>');
    console.error([...dupes, ...invalid].slice(0, 5).join('\n'));
    process.exitCode = 1;
    return { count: entries.length, path: OUT_PATH, ok: false };
  }

  const previous = fs.existsSync(OUT_PATH) ? fs.readFileSync(OUT_PATH, 'utf8') : '';
  if (previous !== xml) fs.writeFileSync(OUT_PATH, xml, 'utf8');
  console.log('Sitemap written: ' + entries.length + ' URLs → ' + OUT_PATH + (previous === xml ? ' (unchanged)' : ''));
  return { count: entries.length, path: OUT_PATH, ok: true };
}

/** Installs call this with the paths they touched; the whole sitemap is rebuilt. */
function patchSitemap(urlPaths) {
  const before = new Set(fs.existsSync(OUT_PATH) ? locsOf(fs.readFileSync(OUT_PATH, 'utf8')) : []);
  generateSitemap();
  const wanted = [...new Set((urlPaths || []).filter(Boolean).map(normalizePath))].map((p) => BASE_URL + p);
  const after = new Set(locsOf(fs.readFileSync(OUT_PATH, 'utf8')));
  const added = wanted.filter((u) => after.has(u) && !before.has(u)).length;
  const missing = wanted.filter((u) => !after.has(u));
  if (missing.length) console.log('Sitemap: not listed (noindex or missing): ' + missing.join(', '));
  const updated = wanted.length - added - missing.length;
  console.log('Sitemap patched: ' + updated + ' updated, ' + added + ' added');
  return { updated, added };
}

if (require.main === module) {
  generateSitemap();
}

module.exports = {
  ROOT,
  generateSitemap,
  patchSitemap,
  collectEntries,
  normalizePath
};
