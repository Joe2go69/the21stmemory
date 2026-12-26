/**
 * Head polish for the pages that are generated outside the dive/quiz
 * pipeline: the comic readers, the Comics / Listen / Radio / News hubs and
 * the 404 page. Idempotent — run it as often as you like.
 *
 *   node scripts/polish-seo.js
 *
 * - og:url always uses content= and matches the canonical.
 * - Comic titles drop the " — A 21st Memory Comic" padding (kept ≤60 chars).
 * - 1200x630 share cards (python3 scripts/generate-share-cards.py --comics /
 *   --hubs) are used as og:image / twitter:image, with their size declared.
 * - JSON-LD: ComicStory + BreadcrumbList on comic readers, CollectionPage +
 *   BreadcrumbList on the hubs (rewritten between seo-polish markers).
 * - The hub's own banner (the LCP image) loads eagerly with high priority.
 * - 404.html gets the apple-touch-icon and manifest links.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://21stmemory.com';
const SOURCES = ['alice', 'breakdown', 'ascension', 'revelations', 'special-requests'];
const LD_START = '<!-- seo-polish:jsonld:start -->';
const LD_END = '<!-- seo-polish:jsonld:end -->';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const version = (rel) => crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 8);
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const unescape = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const meta = (html, re) => { const m = re.exec(html); return m ? unescape(m[1]) : ''; };

function comics() {
  const list = [];
  for (const source of SOURCES) {
    const dir = path.join(ROOT, 'data', source + '-topics');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      let t;
      try { t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
      const c = t.comic;
      if (!c || !c.reader_href) continue;
      list.push({ source, topicId: f.replace(/\.json$/, ''), topicTitle: t.title, ...c });
    }
  }
  return list.sort((a, b) => (a.order || 999) - (b.order || 999) || a.reader_href.localeCompare(b.reader_href));
}

function fixOgUrl(html) {
  const canonical = meta(html, /<link rel="canonical" href="([^"]+)"/);
  html = html.replace(/<meta property="og:url" href="([^"]*)">/, '<meta property="og:url" content="$1">');
  if (canonical) html = html.replace(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + attr(canonical) + '">');
  return html;
}

function setShareCard(html, cardRel, alt) {
  if (!exists(cardRel)) return html;
  const url = BASE + '/' + cardRel + '?v=' + version(cardRel);
  const type = cardRel.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  html = html
    .replace(/(<meta property="og:image" content=")[^"]*(">)/, (a, b, c) => b + url + c)
    .replace(/(<meta name="twitter:image" content=")[^"]*(">)/, (a, b, c) => b + url + c)
    .replace(/\n[ \t]*<meta property="og:image:(?:type|width|height)" content="[^"]*">/g, '');
  html = html.replace(/(\n([ \t]*)<meta property="og:image" content="[^"]*">)/, (all, line, indent) =>
    line + '\n' + indent + '<meta property="og:image:type" content="' + type + '">' +
    '\n' + indent + '<meta property="og:image:width" content="1200">' +
    '\n' + indent + '<meta property="og:image:height" content="630">');
  if (alt && !/property="og:image:alt"/.test(html)) {
    html = html.replace(/(\n([ \t]*)<meta property="og:image:height" content="630">)/, (all, line, indent) => line + '\n' + indent + '<meta property="og:image:alt" content="' + attr(alt) + '">');
  }
  return html;
}

function setJsonLd(html, graph) {
  const block = LD_START + '\n<script type="application/ld+json">\n' +
    JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2) + '\n<\/script>\n' + LD_END;
  const re = new RegExp(LD_START + '[\\s\\S]*?' + LD_END);
  if (re.test(html)) return html.replace(re, () => block);
  return html.replace(/\n(\s*)<\/head>/, (all, indent) => '\n' + block + '\n' + indent + '</head>');
}

function eagerHubBanner(html) {
  // The hub's own "You're here" banner is the first big image on the page.
  return html.replace(/(aria-current="page"><img [^>]*?)loading="lazy"( decoding="async")?/, (all, head, dec) =>
    head + 'loading="eager" fetchpriority="high"' + (dec || ''));
}

const ORG = { '@type': 'Organization', '@id': BASE + '/#organization', name: '21st Memory', url: BASE + '/', logo: BASE + '/images/21st-mark.webp' };
const SITE = { '@type': 'WebSite', '@id': BASE + '/#website', name: '21st Memory', url: BASE + '/', publisher: { '@id': BASE + '/#organization' } };

function crumbs(items) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) };
}

let changed = 0;
function write(rel, html, before) {
  if (html !== before) { fs.writeFileSync(path.join(ROOT, rel), html); changed++; }
}

// Comic readers
const allComics = comics();
for (const c of allComics) {
  const rel = c.reader_href;
  if (!exists(rel)) continue;
  const before = read(rel);
  let html = fixOgUrl(before);
  html = html.replace(/ — A 21st Memory Comic \| 21st Memory/g, ' | 21st Memory');
  const slug = path.basename(rel, '.html');
  const title = c.title || meta(html, /<title>([^<|]+?) \|/);
  html = setShareCard(html, 'images/og/comics/' + slug + '.jpg', title + ' — 21st Memory comic');
  const url = BASE + '/' + rel;
  const description = meta(html, /<meta name="description" content="([^"]*)">/);
  html = setJsonLd(html, [
    ORG,
    SITE,
    crumbs([['Home', BASE + '/'], ['Comics', BASE + '/comics/'], [title, url]]),
    {
      '@type': 'ComicStory',
      '@id': url + '#comic',
      name: title,
      headline: title,
      description,
      url,
      image: c.cover_image ? BASE + '/' + c.cover_image : undefined,
      ...(c.pages ? { numberOfPages: c.pages } : {}),
      inLanguage: 'en-US',
      isAccessibleForFree: true,
      isPartOf: { '@id': BASE + '/#website' },
      publisher: { '@id': BASE + '/#organization' },
      about: { '@type': 'Article', '@id': BASE + '/dive/' + c.source + '/' + c.topicId + '.html#article', name: c.topicTitle || undefined }
    }
  ]);
  write(rel, html, before);
}

// Hubs
const HUBS = [
  { rel: 'comics/index.html', name: 'Comics', card: 'images/og-default.webp', items: allComics.filter((c) => exists(c.reader_href)).map((c) => [c.title, BASE + '/' + c.reader_href]) },
  { rel: 'listen/index.html', name: 'Listen', card: 'images/og-default.webp' },
  { rel: 'radio/index.html', name: 'Radio', card: 'images/og/hubs/radio.jpg' },
  { rel: 'news/index.html', name: 'News', card: 'images/og/hubs/news.jpg' }
];
for (const hub of HUBS) {
  if (!exists(hub.rel)) continue;
  const before = read(hub.rel);
  let html = fixOgUrl(before);
  html = setShareCard(html, hub.card, meta(html, /<meta property="og:title" content="([^"]*)">/));
  html = eagerHubBanner(html);
  const url = BASE + '/' + hub.rel.replace(/index\.html$/, '');
  const page = {
    '@type': 'CollectionPage',
    '@id': url + '#page',
    name: meta(html, /<title>([^<]*)<\/title>/),
    description: meta(html, /<meta name="description" content="([^"]*)">/),
    url,
    inLanguage: 'en-US',
    isPartOf: { '@id': BASE + '/#website' },
    publisher: { '@id': BASE + '/#organization' }
  };
  if (hub.items && hub.items.length) {
    page.mainEntity = {
      '@type': 'ItemList',
      numberOfItems: hub.items.length,
      itemListElement: hub.items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, url: item }))
    };
  }
  html = setJsonLd(html, [ORG, SITE, crumbs([['Home', BASE + '/'], [hub.name, url]]), page]);
  write(hub.rel, html, before);
}

// 404 page: same icon set as every other page.
if (exists('404.html')) {
  const before = read('404.html');
  let html = before;
  if (!/rel="apple-touch-icon"/.test(html)) {
    html = html.replace(/(\n([ \t]*)<link rel="icon" href="[^"]*favicon-48\.png[^"]*"[^>]*>)/, (all, line, indent) =>
      line + '\n' + indent + '<link rel="apple-touch-icon" href="https://21stmemory.com/images/apple-touch-icon.png?v=20260811b">');
  }
  if (!/rel="manifest"/.test(html)) {
    html = html.replace(/(\n([ \t]*)<link rel="apple-touch-icon"[^>]*>)/, (all, line, indent) =>
      line + '\n' + indent + '<link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">');
  }
  write('404.html', html, before);
}

console.log('polish-seo: ' + changed + ' file(s) updated');

// PR 3: shorter search descriptions and distinct titles for dive pages that share a title.
console.log(`polish-search-meta: ${require('./polish-search-meta').run()} file(s) updated`);
