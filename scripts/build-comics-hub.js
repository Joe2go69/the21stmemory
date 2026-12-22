// Build the comics hub page from every topic's `comic` field.
// Usage: node scripts/build-comics-hub.js
// Scans data/{source}-topics/*.json, writes comics/index.html.
// Re-run after adding a comic to a topic (same time as the reader build).
// Cards are SMALL on purpose: the hub has to hold lots of comics, so each
// card is a compact strip (cover thumb + title + series/pages) in a grid,
// not the big mockup panel used on report pages.
// NOTE: every Tailwind class used in the template below must exist in the
// built tailwind.css — the content scan covers scripts/**/*.js (this file)
// but NOT comics/**/*.html, so after changing the cards, rebuild with
// `npm run build:css` and grep the built file for each class before pushing.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://21stmemory.com';
const { renderNavbar, renderFooter } = require('./chrome-renderer');

const SERIES_SHORT = {
  alice: 'Alice',
  breakdown: 'Mega Breakdown',
  ascension: 'Ascension',
  revelations: 'Revelations',
  'special-requests': 'Special Requests',
};

const comics = [];
for (const dir of fs.readdirSync(path.join(ROOT, 'data'))) {
  if (!dir.endsWith('-topics')) continue;
  const sourceId = dir.replace(/-topics$/, '');
  for (const file of fs.readdirSync(path.join(ROOT, 'data', dir))) {
    if (!file.endsWith('.json')) continue;
    const topic = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', dir, file), 'utf8'));
    if (!topic.comic || !topic.comic.reader_href) continue;
    comics.push({
      sourceId,
      topicId: topic.id || file.replace(/\.json$/, ''),
      series: SERIES_SHORT[sourceId] || sourceId,
      title: topic.comic.title || topic.title || 'A 21st Memory Comic',
      readerHref: topic.comic.reader_href,
      cover: topic.comic.cover_image || '',
      pages: topic.comic.pages || null,
      order: topic.comic.order || 999,
    });
  }
}
const SERIES_ORDER = ['alice', 'breakdown', 'ascension', 'revelations', 'special-requests'];
comics.sort((a, b) =>
  SERIES_ORDER.indexOf(a.sourceId) - SERIES_ORDER.indexOf(b.sourceId) ||
  a.order - b.order || a.title.localeCompare(b.title));
// Number within series (story order via comic.order in the topic JSON).
const perSeries = {};
for (const c of comics) { perSeries[c.sourceId] = (perSeries[c.sourceId] || 0) + 1; c.number = perSeries[c.sourceId]; }

const ASSET_BASE = '../';
const navbarData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/navbar.json'), 'utf8'));
const footerData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/footer.json'), 'utf8'));
const navbarHTML = renderNavbar(navbarData, { basePath: ASSET_BASE });
const footerHTML = renderFooter(footerData, { basePath: ASSET_BASE });

function cardHTML(c) {
  const pages = c.pages ? ` · ${c.pages} pages` : '';
  const slug = c.readerHref.split('/').pop().replace(/\.html$/, '');
  const cover = c.cover
    ? `<img src="${ASSET_BASE}${c.cover}" alt="Cover of ${c.title}" class="shrink-0 w-16 md:w-20 rounded-md" loading="lazy" decoding="async">`
    : '';
  const startHere = c.sourceId === 'alice' && c.number === 1
    ? ' <span style="background:var(--accent-gold);color:#0F0A1F;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;vertical-align:2px">START HERE</span>'
    : '';
  return `<a href="${ASSET_BASE}${c.readerHref}" class="block" data-comic-slug="${slug}" aria-label="Read the comic: ${c.title}">
        <div class="flex flex-row gap-4 items-center p-4 rounded-md" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-gold-muted)">
          ${cover}
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-gold)">${c.series} #${c.number}</span> — ${c.title}${startHere}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${pages.replace(' · ', '')}<span class="comic-read-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Read</span></p>
          </div>
        </div>
      </a>`;
}
const sections = SERIES_ORDER
  .map((sourceId) => {
    const list = comics.filter((c) => c.sourceId === sourceId);
    if (!list.length) return '';
    return `<section class="mb-10">
        <h2 class="text-xl md:text-2xl font-semibold mb-4">${list[0].series} <span class="text-sm text-mem-dim font-normal">· ${list.length} comic${list.length === 1 ? '' : 's'}, in story order</span></h2>
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        ${list.map(cardHTML).join('\n')}
        </div>
      </section>`;
  })
  .join('\n');

const html = `<!DOCTYPE html>
<html lang="en" style="color-scheme:dark;background-color:#0F0A1F">
<head>
    <meta charset="UTF-8">
    <meta name="color-scheme" content="dark">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Comics | 21st Memory</title>
    <meta name="description" content="Every 21st Memory comic in one place — each one opens its own reader.">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${BASE_URL}/comics/">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${BASE_URL}/comics/">
    <meta property="og:site_name" content="21st Memory">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="Comics | 21st Memory">
    <meta property="og:description" content="Every 21st Memory comic in one place — each one opens its own reader.">
    <meta property="og:image" content="${BASE_URL}/images/og-default.webp">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@The21stMemory">
    <meta name="twitter:title" content="Comics | 21st Memory">
    <meta name="twitter:description" content="Every 21st Memory comic in one place — each one opens its own reader.">
    <meta name="twitter:image" content="${BASE_URL}/images/og-default.webp">
        <!-- Critical paint: solid vault color before main.css (prevents white flash) -->
    <style>html,body{background-color:#0F0A1F;color-scheme:dark}body{padding-top:calc(5rem + env(safe-area-inset-top,0px))}</style>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=21" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=21">
</head>
<body class="cosmic-bg page-interior">
    <a href="#main" class="skip-link">Skip to content</a>
    ${navbarHTML}
    <main id="main">
    <div class="max-w-6xl mx-auto px-6 page-shell">
      <div class="mt-6 mb-8">
        <h1 class="page-hero-title--dive">Comics</h1>
        <p class="text-mem-dim mt-3">Every 21st Memory comic in one place, grouped by series in story order. Tap a card to open its reader — read ones get a ✓.</p>
        <p id="comics-progress" class="mt-2" style="color:var(--accent-violet-text);font-weight:600"></p>
      </div>
      ${sections || `<p class="text-mem-dim mb-12">No comics yet — the first one is on its way.</p>`}
    </div>
    </main>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js" defer></script>
    <script src="${ASSET_BASE}assets/js/comics-read.js" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'comics', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Comics hub written → comics/index.html (${comics.length} comic${comics.length === 1 ? '' : 's'})`);
