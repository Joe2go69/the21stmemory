// Build a comic reader page from a topic's `comic` field.
// Usage: node scripts/build-comic-reader.js alice/cosmology
// Reads data/{source}-topics/{id}.json, writes the page at comic.reader_href.
// The comic PDF itself stays on Drive; the page embeds the Drive preview.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://21stmemory.com';
const { renderNavbar, renderFooter } = require('./chrome-renderer');
const { renderComicChain } = require('./lib/comic-order');

const [sourceId, topicId] = (process.argv[2] || '').split('/');
if (!sourceId || !topicId) {
  console.error('Usage: node scripts/build-comic-reader.js <source>/<topic-id>');
  process.exit(1);
}

const topicPath = path.join(ROOT, 'data', `${sourceId}-topics`, `${topicId}.json`);
const topic = JSON.parse(fs.readFileSync(topicPath, 'utf8'));
const comic = topic.comic;
if (!comic || !comic.reader_href || !comic.drive_file_id) {
  console.error(`No comic configured on ${sourceId}/${topicId}`);
  process.exit(1);
}

const ASSET_BASE = '../';
const navbarData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/navbar.json'), 'utf8'));
const footerData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/footer.json'), 'utf8'));
const navbarHTML = renderNavbar(navbarData, { basePath: ASSET_BASE });
const footerHTML = renderFooter(footerData, { basePath: ASSET_BASE });

const title = comic.title || 'A 21st Memory Comic';
const canonical = `${BASE_URL}/${comic.reader_href}`;
const previewUrl = `https://drive.google.com/file/d/${comic.drive_file_id}/preview`;
const downloadUrl = `https://drive.google.com/file/d/${comic.drive_file_id}/view?usp=sharing`;
const backHref = `${ASSET_BASE}dive/${sourceId}/${topicId}.html`;
const backLabel = topic.title || topicId;
const pages = comic.pages ? ` — ${comic.pages} pages` : '';
const cover = comic.cover_image ? `${BASE_URL}/${comic.cover_image}` : `${BASE_URL}/images/og-default.webp`;
const description = comic.blurb || `${title} — a 21st Memory comic.`;

const html = `<!DOCTYPE html>
<html lang="en" style="color-scheme:dark;background-color:#0F0A1F">
<head>
    <meta charset="UTF-8">
    <meta name="color-scheme" content="dark">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title} — A 21st Memory Comic | 21st Memory</title>
    <meta name="description" content="${description}">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${canonical}">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta property="og:type" content="article">
    <meta property="og:url" content="${canonical}">
    <meta property="og:site_name" content="21st Memory">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="${title} — A 21st Memory Comic | 21st Memory">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${cover}">
    <meta property="og:image:alt" content="${title} — 21st Memory">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@The21stMemory">
    <meta name="twitter:title" content="${title} — A 21st Memory Comic | 21st Memory">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${cover}">
    <meta name="twitter:image:alt" content="${title} — 21st Memory">
        <!-- Critical paint: solid vault color before main.css (prevents white flash) -->
    <style>html,body{background-color:#0F0A1F;color-scheme:dark}body{padding-top:calc(5rem + env(safe-area-inset-top,0px))}</style>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=37" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=37">
</head>
<body class="cosmic-bg page-interior">
    <a href="#main" class="skip-link">Skip to content</a>
    ${navbarHTML}
    <main id="main">
    <div class="max-w-6xl mx-auto px-6 page-shell">
      <p class="mt-6"><a href="${backHref}" class="text-link">← Back to ${backLabel}</a> <span class="text-mem-dim" aria-hidden="true">·</span> <a href="${ASSET_BASE}comics/" class="text-link">All comics →</a></p>
      <div class="text-center mt-6">
        <p class="text-sm tracking-wide text-mem-dim">A 21st Memory Comic${pages}</p>
        <h1 class="page-hero-title--dive mt-2">${title}</h1>
        ${comic.blurb ? `<p class="text-mem-dim max-w-2xl mx-auto mt-4">${comic.blurb}</p>` : ''}
      </div>
      <div class="mx-auto mt-8" style="max-width:560px">
        <iframe src="${previewUrl}" title="${title} — comic reader" style="width:100%;aspect-ratio:9/16;border:0" allow="autoplay" loading="lazy"></iframe>
      </div>
      <div class="text-center mt-8 mb-12">
        <a href="${downloadUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary">Download PDF</a>
        <p class="text-xs text-mem-dim tracking-wide mt-4">Free archive · No religion · No finance · No gatekeeping</p>
      </div>
      ${renderComicChain(comic.reader_href, ASSET_BASE)}
    </div>
    </main>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js?v=15" defer></script>
    <script src="${ASSET_BASE}assets/js/comics-read.js" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, comic.reader_href);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Comic reader written → ${comic.reader_href}`);
