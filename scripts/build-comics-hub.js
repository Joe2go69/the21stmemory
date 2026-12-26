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
const { esc, filterHTML, groupHTML, randomCardHTML, recentCardHTML, spotlightsHTML } = require('./lib/hub-list');
const { imageWidth, srcsetFromCandidates } = require('./lib/image-variants');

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
const recent = comics.reduce((a, b) => ((b.order || 0) > (a.order || 0) ? b : a), comics[0]);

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
  return `<a href="${ASSET_BASE}${c.readerHref}" class="block" data-comic-slug="${slug}">
        <div class="flex flex-row gap-4 items-center p-4 rounded-md" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-gold-muted)">
          ${cover}
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-gold)">${c.series} #${c.number}</span> — ${c.title}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${pages.replace(' · ', '')}<span class="comic-read-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Read</span></p>
          </div>
        </div>
      </a>`;
}

// Grid covers load a 320/560px display copy (images/thumbs/comics/, made by
// sharp from the original, never upscaled); the full cover stays the largest
// srcset candidate for big retina screens. Real width descriptors + width/height.
function coverImg(cover, sizes) {
  const name = String(cover).replace(/^images\/comics\//, '').replace(/\.webp$/, '');
  const thumbs = [320, 560].map((w) => `images/thumbs/comics/${name}-${w}.webp`);
  if (!thumbs.every((t) => fs.existsSync(path.join(ROOT, t)))) {
    return `<img src="${ASSET_BASE}${cover}" alt="" loading="lazy" decoding="async">`;
  }
  const w = imageWidth(cover);
  const h = w ? Math.round(w * 1400 / 788) : null;
  const set = srcsetFromCandidates([...thumbs.map((rel) => ({ rel })), { rel: cover }], (p) => ASSET_BASE + p);
  return `<img src="${ASSET_BASE}${thumbs[0]}" srcset="${set}" sizes="${sizes}"${w ? ` width="${w}" height="${h}"` : ''} alt="" loading="lazy" decoding="async">`;
}

function rowHTML(c) {
  const slug = c.readerHref.split('/').pop().replace(/\.html$/, '');
  const cover = c.cover
    ? `<span class="hub-row__thumb">${coverImg(c.cover, '(max-width: 760px) calc(50vw - 46px), 250px')}</span>`
    : '<span class="hub-row__thumb"></span>';
  const search = `${c.series} ${c.title}`.toLowerCase();
  return `<a href="${ASSET_BASE}${c.readerHref}" class="hub-row" data-comic-slug="${slug}" data-hub-search="${esc(search)}" style="display:block">
          <span class="hub-row__main">
            ${cover}
            <span class="hub-row__body">
              <span class="hub-row__title"><span class="hub-row__num">${c.series} #${c.number}</span> — ${esc(c.title)}</span>
              <span class="hub-row__meta">${c.pages ? c.pages + ' pages' : 'Comic'}<span class="comic-read-mark" style="display:none;align-items:center;gap:4px;margin-left:8px;color:#7ee2a8;font-weight:600">✓ Read</span></span>
            </span>
            <span class="hub-row__chev" aria-hidden="true">›</span>
          </span>
        </a>`;
}
let groupIndex = 0;
const sections = SERIES_ORDER
  .map((sourceId) => {
    const list = comics.filter((c) => c.sourceId === sourceId);
    const total = comics.filter((c) => c.sourceId === sourceId).length;
    if (!total) return '';
    const open = groupIndex++ === 0;
    return groupHTML(list[0].series, `${total} comic${total === 1 ? '' : 's'}, in story order`, open, list.map(rowHTML).join('\n'));
  })
  .join('\n');

// Compact format cards in one row (Joe, 2026-12-22): Comics / Books /
// Quizzes as small image cards beside each other, same pattern as the
// News/Radio/Listen hubs. Current page's card is marked, not a link.
// Books links to Comics with a banner card; this links back.
function formatCard(c) {
  const border = c.current ? 'border:2px solid var(--accent-violet-bright)' : 'border:1px solid #2C2150';
  const inner = `<img src="../images/${c.img}-800.webp" srcset="../images/${c.img}-800.webp 800w, ../images/${c.img}-1280.webp 1280w" sizes="(max-width: 760px) 100vw, 380px" alt="" width="800" height="450" ${c.current ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
          <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:1.6rem 1rem .8rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
            <span style="display:block;color:#B7A6E8;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">${c.eyebrow}${c.current ? ' · You\'re here' : ''}</span>
            <strong style="display:block;color:#F3EFFF;font-size:18px;letter-spacing:-.01em;line-height:1.25">${c.title}</strong>
            <span style="display:block;color:#CFC3F2;font-size:13px;margin-top:2px;line-height:1.4">${c.line}</span>
          </span>`;
  const style = `display:block;position:relative;${border};border-radius:16px;overflow:hidden;height:132px`;
  return c.current
    ? `<div style="${style}" aria-current="page">${inner}</div>`
    : `<a href="${c.href}" style="${style};text-decoration:none">${inner}</a>`;
}
function formatRow(cards) {
  return `<style>.fmt-row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:1.5rem}@media(max-width:760px){.fmt-row{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin-left:-24px;margin-right:-24px;padding:2px 24px 6px}.fmt-row::-webkit-scrollbar{display:none}.fmt-row>*{flex:0 0 78vw;scroll-snap-align:start}}</style>
      <div class="fmt-row">
        ${cards.map(formatCard).join('\n        ')}
      </div>`;
}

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
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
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
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=43" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=43">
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
      ${formatRow([
        { img: 'comics-banner', eyebrow: '📖 Comics', title: '21st Memory Comics', line: `${comics.length} comic${comics.length === 1 ? '' : 's'}, in story order`, current: true },
        { img: 'books-banner', eyebrow: '📚 Books', title: '21st Memory Books', line: 'Free PDF & EPUB — paperbacks too →', href: '../books.html' },
        { img: 'quizzes-banner', eyebrow: '🧠 Quizzes', title: '21st Memory Quizzes', line: 'Test what you remember →', href: '../quizzes.html' },
      ])}
      ${spotlightsHTML(randomCardHTML({ mode: 'comic', sub: 'Opens a random comic from this page. Wherever it lands is where you were meant to start.', btn: 'Open random comic' }), recentCardHTML({ title: recent.title, sub: recent.series + ' \u00b7 Comic' + (recent.pages ? ' \u00b7 ' + recent.pages + ' pages' : ''), img: recent.cover ? ASSET_BASE + recent.cover : '', href: ASSET_BASE + recent.readerHref, btn: 'Read' }))}
      <div class="comics-grid" data-hub-list>
      ${comics.length > 2 ? filterHTML('Filter comics…') : ''}
      ${sections || `<p class="text-mem-dim mb-12">No comics yet — the first one is on its way.</p>`}
      </div>
    </div>
    </main>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js?v=15" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-filter.js?v=1" defer></script>
    <script src="${ASSET_BASE}assets/js/comics-read.js" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-random.js?v=2" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'comics', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Comics hub written → comics/index.html (${comics.length} comic${comics.length === 1 ? '' : 's'})`);
