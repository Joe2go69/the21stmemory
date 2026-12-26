/**
 * Static per-series landing pages: series-{id}.html
 *
 * Each page is topics.html (chrome + SEO already inlined) with its own
 * <title>, description, canonical, Open Graph / Twitter tags, JSON-LD and a
 * pre-rendered hero, so link previews (Facebook, Telegram, X, iMessage) and
 * search engines see the right series without running JavaScript.
 * topics.js reads <html data-series-id> and renders the same topics UI.
 *
 * Old links (topics.html?source={id}) redirect here from topics.html.
 *
 * Run after inline-chrome + inject-seo (part of `npm run build`):
 *   node scripts/build-series-pages.js
 */
const fs = require('fs');
const path = require('path');
const { srcsetFromCandidates } = require('./lib/image-variants');

const ROOT = path.join(__dirname, '..');
const seo = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/seo.json'), 'utf8'));
const { baseUrl, brand } = seo;

const SERIES_LABELS = {
  alice: 'Foundational rabbit-hole series',
  breakdown: 'Final-stage Great Awakening notes',
  ascension: 'EMF ascension process',
  revelations: 'Six-part revelations synopsis',
  'special-requests': 'Requested studies',
  'mind-map': 'The whole record, mapped'
};

// Series with published books (books.html anchors). Only these get a book button.
const BOOK_ANCHORS = {
  ascension: 'ascension',
  revelations: 'revelations'
};

// Matches topics.html head SEO block: <title> … first </script> (JSON-LD)
const SEO_REGEX = /(\r?\n)(?:    )+<title>[\s\S]*?<\/script>/;
const REDIRECT_REGEX = /\s*<!-- series-redirect:start -->[\s\S]*?<!-- series-redirect:end -->/;
const SHELF_SCRIPT_REGEX = /<script>if\(\/\[\?&\]source=\/\.test\(location\.search\)\)document\.documentElement\.classList\.add\('has-source-shelf'\);<\/script>/;

function seriesPath(id) {
  return `/series-${id}.html`;
}

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** First sentence(s) up to ~160 chars, cut on a word boundary. */
function metaDescription(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trim().length > max) break;
    out = (out + s).trim() + ' ';
  }
  out = out.trim();
  if (out.length >= 80) return out;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:—–-]+$/, '')}…`;
}

function ogImageFor(id) {
  const rel = `images/og/series-${id}.jpg`;
  if (fs.existsSync(path.join(ROOT, rel))) {
    return { url: `${baseUrl}/${rel}`, width: 1200, height: 630, type: 'image/jpeg' };
  }
  const fallback = `images/${id}-codex-card-960.webp`;
  if (fs.existsSync(path.join(ROOT, fallback))) {
    return { url: `${baseUrl}/${fallback}`, width: 960, height: 524, type: 'image/webp' };
  }
  return {
    url: brand.defaultImage,
    width: brand.defaultImageWidth || 1200,
    height: brand.defaultImageHeight || 630,
    type: 'image/webp'
  };
}

function loadSeries() {
  const { sources } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sources.json'), 'utf8'));
  return sources.map((s) => {
    const indexPath = path.join(ROOT, 'data', `${s.id}-topics-index.json`);
    const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {};
    return {
      id: s.id,
      title: index.title || s.title,
      subtitle: index.subtitle || '',
      description: index.description || '',
      // Short, complete search/share description (≤160 chars), written by hand.
      metaDescription: index.meta_description || ''
    };
  });
}

function buildHead(series) {
  const url = `${baseUrl}${seriesPath(series.id)}`;
  const title = `${series.title} | ${brand.name}`;
  // No live counts in static meta: installs don't rebuild these pages, so counts would go stale.
  const description = series.metaDescription
    || metaDescription(series.description || `${series.title} — topics from the ${brand.name} Codex.`);
  const ogDescription = series.metaDescription || metaDescription(series.description || description, 200);
  const img = ogImageFor(series.id);
  const iconV = '20260811b';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        name: brand.name,
        url: baseUrl,
        logo: brand.logo
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: baseUrl,
        name: brand.name,
        publisher: { '@id': `${baseUrl}/#organization` },
        inLanguage: 'en-US'
      },
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: series.title,
        description,
        isPartOf: { '@id': `${baseUrl}/#website` },
        about: { '@id': `${baseUrl}/#organization` },
        primaryImageOfPage: { '@type': 'ImageObject', url: img.url, width: img.width, height: img.height },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        inLanguage: 'en-US'
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Codex', item: `${baseUrl}/codex.html` },
          { '@type': 'ListItem', position: 2, name: series.title, item: url }
        ]
      }
    ]
  };

  return `
    <title>${escapeAttr(title)}</title>
    <meta name="description" content="${escapeAttr(description)}">
    <meta name="application-name" content="${escapeAttr(brand.name)}">
    <meta name="color-scheme" content="dark">
    <meta name="theme-color" content="${escapeAttr(brand.themeColor || '#0F0A1F')}">
    <link rel="canonical" href="${url}">
    <link rel="home" href="${baseUrl}/">
    <link rel="icon" href="${baseUrl}/images/favicon.webp?v=${iconV}" type="image/webp">
    <link rel="icon" href="${baseUrl}/images/favicon-48.png?v=${iconV}" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${baseUrl}/images/apple-touch-icon.png?v=${iconV}">
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:site_name" content="${escapeAttr(brand.name)}">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="${escapeAttr(series.title)}">
    <meta property="og:description" content="${escapeAttr(ogDescription)}">
    <meta property="og:image" content="${img.url}">
    <meta property="og:image:type" content="${img.type}">
    <meta property="og:image:width" content="${img.width}">
    <meta property="og:image:height" content="${img.height}">
    <meta property="og:image:alt" content="${escapeAttr(series.title)} — ${escapeAttr(brand.name)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="${escapeAttr(brand.twitterSite || '@The21stMemory')}">
    <meta name="twitter:title" content="${escapeAttr(series.title)}">
    <meta name="twitter:description" content="${escapeAttr(ogDescription)}">
    <meta name="twitter:image" content="${img.url}">
    <meta name="twitter:image:alt" content="${escapeAttr(series.title)} — ${escapeAttr(brand.name)}">

<script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
</script>`;
}

// Same display copies and sizes as the preload in topics.html and the hero
// topics.js paints (seriesHeroSrcsetAttrs in shared.js). Phones get the 480/800
// copies; the original stays the zoom/lightbox file (data-full-src).
const SERIES_HERO_SIZES = '(max-width: 899px) calc(100vw - 48px), 460px';
function heroSrcset(id, image) {
  const widths = [480, 800];
  const files = widths.map((w) => `images/thumbs/series/${id}-codex-card-${w}.webp`);
  if (!files.every((f) => fs.existsSync(path.join(ROOT, f)))) return '';
  const candidates = files.map((f, i) => ({ rel: f, width: widths[i] }));
  candidates.push({ rel: image, width: 1152 });
  return ` srcset="${srcsetFromCandidates(candidates)}" sizes="${SERIES_HERO_SIZES}" data-srcset-fallback`;
}

/** Same markup topics.js paints first (paintSourceHeroShell), with the title filled in. */
function buildHeroShell(series) {
  const label = SERIES_LABELS[series.id] || 'Transmission archive';
  const image = `images/${series.id}-codex-card.webp`;
  const hasImage = fs.existsSync(path.join(ROOT, image));
  const bookAnchor = BOOK_ANCHORS[series.id];
  const bookBtn = bookAnchor
    ? `<div class="source-hero-actions"><a href="books.html#${bookAnchor}" class="btn-secondary">Get the Book — Free</a></div>`
    : '';
  return `<div id="source-header" class="source-hero-host mb-0" aria-busy="true">
    <article class="source-hero" aria-busy="true" style="background-color:#0F0A1F">
      <div class="source-hero-grid">
        <div class="source-hero-copy">
          <p class="source-hero-eyebrow">${escapeAttr(label)}</p>
          <h1 id="source-hero-title" class="source-hero-title">${escapeAttr(series.title)}</h1>${bookBtn ? `\n          ${bookBtn}` : ''}
        </div>
        <div class="source-hero-media" style="background-color:#0F0A1F">
          ${hasImage ? `<img src="${image}"${heroSrcset(series.id, image)} data-full-src="${image}" alt="" class="source-hero-img" width="640" height="800" loading="eager" fetchpriority="high" decoding="async" style="background-color:#0F0A1F">` : ''}
          <span class="source-hero-media-fade" aria-hidden="true"></span>
        </div>
      </div>
    </article>
  </div>`;
}

// topics.html carries a pre-rendered series chooser (scripts/build-browse-cards.js).
// Series pages get the empty hero host and the topic-list skeleton instead.
const CHOOSER_HEADER_REGEX = /<!-- chooser-header:start -->[\s\S]*?<!-- chooser-header:end -->/;
const CHOOSER_CARDS_REGEX = /<!-- chooser-cards:start -->[\s\S]*?<!-- chooser-cards:end -->/;
const SERIES_TOPICS_SKELETON = `<div id="topics-container" class="min-h-[400px]" aria-busy="true">
            <div class="skeleton-panel" aria-hidden="true">
                <div class="skeleton skeleton-bar" style="width:50%"></div>
                <div class="skeleton skeleton-category-card static-card mt-6" style="background-color:#0F0A1F"><div class="skeleton skeleton-block" style="height:5rem"></div></div>
                <div class="skeleton skeleton-category-card static-card mt-6" style="background-color:#0F0A1F"><div class="skeleton skeleton-block" style="height:5rem"></div></div>
            </div>
        </div>`;

function buildSeriesPage(template, series) {
  let html = template;
  if (!CHOOSER_HEADER_REGEX.test(html) || !CHOOSER_CARDS_REGEX.test(html)) {
    throw new Error('topics.html: chooser markers not found (run scripts/build-browse-cards.js)');
  }
  html = html.replace(CHOOSER_HEADER_REGEX, '<div id="source-header" class="source-hero-host mb-0" aria-busy="true"></div>');
  html = html.replace(CHOOSER_CARDS_REGEX, SERIES_TOPICS_SKELETON);
  html = html.replace('class="home-section-anchor mb-6" hidden>', 'class="home-section-anchor mb-6">');
  if (!SEO_REGEX.test(html)) throw new Error('topics.html: SEO block not found');
  html = html.replace(SEO_REGEX, (m, nl) => `${nl}${buildHead(series).replace(/^\n/, '')}`);
  html = html.replace(REDIRECT_REGEX, '');
  html = html.replace(
    SHELF_SCRIPT_REGEX,
    "<script>document.documentElement.classList.add('has-source-shelf');</script>"
  );
  html = html.replace(/<html lang="en"/, `<html lang="en" data-series-id="${escapeAttr(series.id)}"`);
  html = html.replace(
    /<div id="source-header" class="source-hero-host mb-0" aria-busy="true"><\/div>/,
    buildHeroShell(series)
  );
  return html;
}

function buildSeriesPages() {
  const template = fs.readFileSync(path.join(ROOT, 'topics.html'), 'utf8');
  const series = loadSeries();
  const written = [];
  for (const s of series) {
    const out = path.join(ROOT, `series-${s.id}.html`);
    const html = buildSeriesPage(template, s);
    const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
    if (prev !== html) fs.writeFileSync(out, html, 'utf8');
    written.push(path.basename(out));
  }
  console.log(`Series pages: ${written.join(', ')}`);
  return written;
}

module.exports = { buildSeriesPages, seriesPath };

if (require.main === module) buildSeriesPages();
