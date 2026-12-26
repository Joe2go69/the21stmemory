/**
 * SEO / metadata audit for every public HTML page.
 *   node scripts/audit-seo.js          -> prints a summary
 *   node scripts/audit-seo.js --json   -> JSON details
 *   node scripts/audit-seo.js --strict -> exit 1 when any count is non-zero
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://21stmemory.com';
const SKIP_DIRS = new Set(['node_modules', '.git', 'scripts', 'assets', 'images', 'data', '.github', '.grok', 'books']);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (dir === ROOT && SKIP_DIRS.has(name)) continue;
      walk(full, out);
    } else if (name.endsWith('.html')) out.push(path.relative(ROOT, full).split(path.sep).join('/'));
  }
  return out;
}

const attr = (html, re) => { const m = re.exec(html); return m ? m[1] : null; };

async function main() {
  const files = walk(ROOT).filter((f) => !/(^|\/)_/.test(f));
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
  const locSet = new Set(locs);
  const res = {
    sitemapUrls: locs.length,
    sitemapDuplicates: locs.filter((l, i) => locs.indexOf(l) !== i),
    sitemapDistinctLastmod: new Set(lastmods).size,
    sitemapMissingIndexable: [],
    sitemapNoindexListed: [],
    diveTitlesOver60: [],
    missingJsonLd: [],
    invalidJsonLd: [],
    malformedOgUrl: [],
    duplicateQuizTitles: [],
    duplicateQuizH1: [],
    ogImageNot1200x630: [],
    ogImageMissingFile: [],
    inlineFullInfographics: [],
    faviconIco: fs.existsSync(path.join(ROOT, 'favicon.ico'))
  };
  const quizTitles = new Map();
  const quizH1 = new Map();
  const dimCache = new Map();
  for (const f of files) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html);
    const redirect = /http-equiv=["']refresh["']/i.test(html);
    const url = BASE + '/' + f.replace(/(^|\/)index\.html$/, '$1');
    const indexable = !noindex && !redirect && f !== '404.html';
    if (indexable && !locSet.has(url)) res.sitemapMissingIndexable.push(f);
    if (!indexable && locSet.has(url)) res.sitemapNoindexListed.push(f);
    if (!indexable) continue;
    const title = attr(html, /<title>([^<]*)<\/title>/i) || '';
    if (f.startsWith('dive/') && title.length > 60) res.diveTitlesOver60.push(title.length + ' ' + f);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    if (!ld.length) res.missingJsonLd.push(f);
    for (const m of ld) { try { JSON.parse(m[1]); } catch (e) { res.invalidJsonLd.push(f); } }
    const ogTag = attr(html, /(<meta[^>]+property=["']og:url["'][^>]*>)/i);
    const canonical = attr(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i);
    const ogUrl = ogTag ? attr(ogTag, /content=["']([^"']+)/i) : null;
    if (!ogUrl || !ogUrl.startsWith(BASE + '/') || /[^:]\/\//.test(ogUrl) || (canonical && canonical !== ogUrl)) {
      res.malformedOgUrl.push(f + ' -> ' + (ogTag || 'missing'));
    }
    if (f.startsWith('quiz/') && !f.endsWith('_template.html')) {
      (quizTitles.get(title) || quizTitles.set(title, []).get(title)).push(f);
      const h1 = (attr(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i) || '').replace(/<[^>]+>/g, '').trim();
      if (h1) (quizH1.get(h1) || quizH1.set(h1, []).get(h1)).push(f);
    }
    const og = attr(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i);
    if (og) {
      const rel = og.replace(BASE + '/', '').split('?')[0];
      const file = path.join(ROOT, rel);
      if (!fs.existsSync(file)) res.ogImageMissingFile.push(f + ' -> ' + rel);
      else {
        if (!dimCache.has(rel)) { const m = await sharp(file).metadata(); dimCache.set(rel, m.width + 'x' + m.height); }
        const dim = dimCache.get(rel);
        if (dim !== '1200x630') res.ogImageNot1200x630.push(f + ' -> ' + rel + ' (' + dim + ')');
      }
    }
    if (f.startsWith('dive/')) {
      for (const m of html.matchAll(/data-infographic-src="([^"]+)"[^>]*>\s*<img src="([^"]+)"/g)) {
        if (m[2].includes('/thumbs/')) continue;
        // Originals at or under 1100 px wide are already light: no preview needed.
        const orig = path.join(ROOT, path.dirname(f), m[2]);
        if (!dimCache.has(orig)) { try { dimCache.set(orig, (await sharp(orig).metadata()).width); } catch { dimCache.set(orig, 0); } }
        if (dimCache.get(orig) > 1100) res.inlineFullInfographics.push(f + ' -> ' + m[2]);
      }
    }
  }
  for (const [t, fs2] of quizTitles) if (fs2.length > 1) res.duplicateQuizTitles.push(t + ' x' + fs2.length);
  for (const [t, fs2] of quizH1) if (fs2.length > 1) res.duplicateQuizH1.push(t + ' x' + fs2.length);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(res, null, 2)); return; }
  let bad = 0;
  for (const [k, v] of Object.entries(res)) {
    if (Array.isArray(v)) {
      console.log(k.padEnd(26) + v.length + (v.length ? '  e.g. ' + v.slice(0, 3).join(' | ') : ''));
      bad += v.length;
    } else console.log(k.padEnd(26) + v);
  }
  if (!res.faviconIco) bad += 1;
  if (process.argv.includes('--strict') && bad) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
