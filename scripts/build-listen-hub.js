// Build the Listen hub (Immersive Audio) from every topic's
// `immersive_audio` field. Usage: node scripts/build-listen-hub.js
// Scans data/{source}-topics/*.json, writes listen/index.html.
// Re-run after adding an immersive audio to a topic. Cards link to the
// topic dive page's #immersive-section, where the player lives.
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
const SERIES_ORDER = ['alice', 'breakdown', 'ascension', 'revelations', 'special-requests'];

const items = [];
for (const dir of fs.readdirSync(path.join(ROOT, 'data'))) {
  if (!dir.endsWith('-topics')) continue;
  const sourceId = dir.replace(/-topics$/, '');
  for (const file of fs.readdirSync(path.join(ROOT, 'data', dir))) {
    if (!file.endsWith('.json')) continue;
    const topic = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', dir, file), 'utf8'));
    const audio = topic.immersive_audio;
    if (!audio || !audio.embed_url) continue;
    items.push({
      sourceId,
      topicId: topic.id || file.replace(/\.json$/, ''),
      series: SERIES_SHORT[sourceId] || sourceId,
      title: audio.title || topic.title || 'Immersive Audio',
      duration: audio.duration || '',
      blurb: audio.blurb || '',
      cover: audio.cover_image || '',
      order: audio.order || 999,
      embed: audio.embed_url,
    });
  }
}
items.sort((a, b) =>
  SERIES_ORDER.indexOf(a.sourceId) - SERIES_ORDER.indexOf(b.sourceId) ||
  a.order - b.order || a.title.localeCompare(b.title));
const perSeries = {};
for (const c of items) { perSeries[c.sourceId] = (perSeries[c.sourceId] || 0) + 1; c.number = perSeries[c.sourceId]; }

const ASSET_BASE = '../';
const navbarData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/navbar.json'), 'utf8'));
const footerData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/footer.json'), 'utf8'));
const navbarHTML = renderNavbar(navbarData, { basePath: ASSET_BASE });
const footerHTML = renderFooter(footerData, { basePath: ASSET_BASE });

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function cardHTML(c) {
  const cover = c.cover
    ? `<img src="${ASSET_BASE}${c.cover}" alt="Cover of ${esc(c.title)}" class="immersive-card__cover rounded-md" loading="lazy" decoding="async">`
    : '';
  const startHere = items.length > 1 && c === items[0]
    ? ' <span style="background:var(--accent-violet-bright);color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;vertical-align:2px">START HERE</span>'
    : '';
  return `<div class="immersive-hub-card flex flex-row gap-4 items-start p-4 rounded-md" data-immersive-title="${esc(c.title)}" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-violet)">
          <button type="button" class="immersive-card__cover-wrap shrink-0" data-immersive-play data-embed="${esc(c.embed)}" data-title="${esc(c.title)}" aria-label="Play Immersion episode: ${esc(c.title)}">
            ${cover}
            <span class="immersive-card__play" aria-hidden="true">▶</span>
            ${c.duration ? `<span class="immersive-card__duration">${esc(c.duration)}</span>` : ''}
          </button>
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-violet-text)">${c.series} #${c.number}</span> — ${esc(c.title)}${startHere}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${c.duration ? esc(c.duration) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Listened</span></p>
            ${c.blurb ? `<p class="text-sm mt-1" style="color:var(--text-secondary)">${esc(c.blurb)}</p>` : ''}
            <p class="mt-2 flex flex-wrap gap-3 items-center">
              <button type="button" class="btn-primary immersive-card__cta" data-immersive-play data-embed="${esc(c.embed)}" data-title="${esc(c.title)}">Play</button>
              <a href="${ASSET_BASE}dive/${c.sourceId}/${c.topicId}.html" style="color:var(--accent-violet-text);font-weight:600">Open topic →</a>
            </p>
          </div>
        </div>`;
}
const sections = SERIES_ORDER
  .map((sourceId) => {
    const list = items.filter((c) => c.sourceId === sourceId);
    if (!list.length) return '';
    return `<section class="mb-10">
        <h2 class="text-xl md:text-2xl font-semibold mb-4">${list[0].series} <span class="text-sm text-mem-dim font-normal">· ${list.length} Immersion episode${list.length === 1 ? '' : 's'}, in order</span></h2>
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
    <title>Listen — 21st Memory Immersion | 21st Memory</title>
    <meta name="description" content="21st Memory Immersion — immersive audio from The 21st Memory — voices, music and tone inside each topic. Headphones on, listen inside.">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${BASE_URL}/listen/">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <meta property="og:type" content="website">
    <meta property="og:url" href="${BASE_URL}/listen/">
    <meta property="og:site_name" content="21st Memory">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="Listen — 21st Memory Immersion | 21st Memory">
    <meta property="og:description" content="Voices, music and tone inside each topic. Headphones on, listen inside.">
    <meta property="og:image" content="${BASE_URL}/images/og-default.webp">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@The21stMemory">
    <meta name="twitter:title" content="Listen — 21st Memory Immersion | 21st Memory">
    <meta name="twitter:description" content="Voices, music and tone inside each topic. Headphones on, listen inside.">
    <meta name="twitter:image" content="${BASE_URL}/images/og-default.webp">
    <style>html,body{background-color:#0F0A1F;color-scheme:dark}body{padding-top:calc(5rem + env(safe-area-inset-top,0px))}</style>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=26" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=26">
</head>
<body class="cosmic-bg page-interior">
    <a href="#main" class="skip-link">Skip to content</a>
    ${navbarHTML}
    <main id="main">
    <div class="max-w-6xl mx-auto px-6 page-shell">
      <div class="mt-6 mb-8">
        <h1 class="page-hero-title--dive">Listen</h1>
        <p class="text-mem-dim mt-3">Five ways to listen. <strong>Immersion</strong> below — each topic heard from inside, voices, music and tone carrying what the report explains; press play right on the card, headphones recommended. <strong>Radio</strong> — old-time radio dramas, voices in the dark. <strong>News</strong> — reports from the remembering, the news they buried. <strong>Soundtrack</strong> — songs of the Great Remembering on YouTube. <strong>Podcast</strong> — every long video as audio, on Spotify and podcast apps.</p>
        <p id="listen-progress" class="mt-2" style="color:var(--accent-violet-text);font-weight:600"></p>
        <p class="mt-3" style="display:flex;gap:10px;flex-wrap:wrap">
          <a href="https://open.spotify.com/show/02Z4eZIUCpXQ2bxVT1mLcQ" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">Podcast on Spotify →</a>
          <a href="../network.html" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">All podcast apps →</a>
          <a href="https://rumble.com/playlists/GKeyWuQMrb8" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">Immersion on Rumble →</a>
          <a href="https://www.youtube.com/playlist?list=PLZKlUuYRWYmA" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">Immersion on YouTube — dubbed in multiple languages →</a>
        </p>
      </div>
      <a href="https://www.youtube.com/playlist?list=PLa9Ptp346u_w" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;text-decoration:none;margin-bottom:1.5rem">
        <img src="../images/soundtrack-banner-1280.webp" srcset="../images/soundtrack-banner-800.webp 800w, ../images/soundtrack-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Music</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">21st Memory Soundtrack</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">Songs of the Great Remembering — listen on YouTube ▶</span>
        </span>
      </a>
      <a href="../radio/" style="display:block;position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;text-decoration:none;margin-bottom:1.5rem">
        <img src="../images/radio-banner-1280.webp" srcset="../images/radio-banner-800.webp 800w, ../images/radio-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Old-time radio</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">21st Memory Radio</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">Radio dramas from inside the remembering — turn the lights down and listen →</span>
        </span>
      </a>
      <a href="../news/" style="display:block;position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;text-decoration:none;margin-bottom:1.5rem">
        <img src="../images/news-banner-1280.webp" srcset="../images/news-banner-800.webp 800w, ../images/news-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">News report</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">21st Memory News</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">The news they buried — reports from the remembering →</span>
        </span>
      </a>
      ${sections || `<p class="text-mem-dim mb-12">No Immersion episodes yet — the first one is on its way.</p>`}
    </div>
    </main>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js" defer></script>
    <script src="${ASSET_BASE}assets/js/listen-marks.js?v=2" defer></script>
    <script src="${ASSET_BASE}assets/js/immersive-audio.js?v=2" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'listen', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Listen hub written → listen/index.html (${items.length} immersive audio${items.length === 1 ? '' : 's'})`);
