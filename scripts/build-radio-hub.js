// Build the 21st Memory Radio hub from data/radio.json.
// Usage: node scripts/build-radio-hub.js
// Writes radio/index.html. Re-run after adding an episode to
// data/radio.json (title, embed_url, watch_url, duration, blurb,
// cover_image, series, order). Cards play in place, like Immersive Audio.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://21stmemory.com';
const { renderNavbar, renderFooter } = require('./chrome-renderer');

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radio.json'), 'utf8'));
const playlists = data.playlists || {};
const episodes = (data.episodes || []).slice().sort((a, b) => (a.order || 999) - (b.order || 999));

const ASSET_BASE = '../';
const navbarData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/navbar.json'), 'utf8'));
const footerData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/footer.json'), 'utf8'));
const navbarHTML = renderNavbar(navbarData, { basePath: ASSET_BASE });
const footerHTML = renderFooter(footerData, { basePath: ASSET_BASE });

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function pill(href, label) {
  if (!href) return '';
  return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">${label}</a>`;
}
function cardHTML(ep, i) {
  const cover = ep.cover_image
    ? `<img src="${ASSET_BASE}${esc(ep.cover_image)}" alt="Cover of ${esc(ep.title)}" class="immersive-card__cover rounded-md" loading="lazy" decoding="async">`
    : '';
  const startHere = episodes.length > 1 && i === 0
    ? ' <span style="background:var(--accent-violet-bright);color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;vertical-align:2px">START HERE</span>'
    : '';
  return `<div class="immersive-hub-card flex flex-row gap-4 items-start p-4 rounded-md" data-immersive-title="${esc(ep.title)}" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-violet)">
          <button type="button" class="immersive-card__cover-wrap shrink-0" data-immersive-play data-embed="${esc(ep.embed_url)}" data-title="${esc(ep.title)}" aria-label="Play radio episode: ${esc(ep.title)}">
            ${cover}
            <span class="immersive-card__play" aria-hidden="true">▶</span>
            ${ep.duration ? `<span class="immersive-card__duration">${esc(ep.duration)}</span>` : ''}
          </button>
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-violet-text)">Radio #${i + 1}</span> — ${esc(ep.title)}${startHere}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${ep.duration ? esc(ep.duration) + ' · ' : ''}${ep.series ? esc(ep.series) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Listened</span></p>
            ${ep.blurb ? `<p class="text-sm mt-1" style="color:var(--text-secondary)">${esc(ep.blurb)}</p>` : ''}
            <p class="mt-2 flex flex-wrap gap-3 items-center">
              <button type="button" class="btn-primary immersive-card__cta" data-immersive-play data-embed="${esc(ep.embed_url)}" data-title="${esc(ep.title)}">Play</button>
              ${ep.source && ep.topic_id ? `<a href="${ASSET_BASE}dive/${esc(ep.source)}/${esc(ep.topic_id)}.html" style="color:var(--accent-violet-text);font-weight:600">Open topic →</a>` : ''}
              ${ep.watch_url ? `<a href="${esc(ep.watch_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-violet-text);font-weight:600">Watch on Rumble →</a>` : ''}
            </p>
          </div>
        </div>`;
}

const html = `<!DOCTYPE html>
<html lang="en" style="color-scheme:dark;background-color:#0F0A1F">
<head>
    <meta charset="UTF-8">
    <meta name="color-scheme" content="dark">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>21st Memory Radio — Old-Time Radio Dramas | 21st Memory</title>
    <meta name="description" content="21st Memory Radio — old-time radio dramas from inside the Great Remembering. Voices in the dark, carrying what the reports explain. Headphones on.">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${BASE_URL}/radio/">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <meta property="og:type" content="website">
    <meta property="og:url" href="${BASE_URL}/radio/">
    <meta property="og:site_name" content="21st Memory">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="21st Memory Radio — Old-Time Radio Dramas | 21st Memory">
    <meta property="og:description" content="Voices in the dark, carrying what the reports explain. Headphones on.">
    <meta property="og:image" content="${BASE_URL}/images/radio-banner-1280.webp">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@The21stMemory">
    <meta name="twitter:title" content="21st Memory Radio — Old-Time Radio Dramas | 21st Memory">
    <meta name="twitter:description" content="Voices in the dark, carrying what the reports explain. Headphones on.">
    <meta name="twitter:image" content="${BASE_URL}/images/radio-banner-1280.webp">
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
        <h1 class="page-hero-title--dive">21st Memory Radio</h1>
        <p class="text-mem-dim mt-3">Old-time radio dramas from inside the Great Remembering — voices in the dark, carrying what the reports explain. Press play right on the card, headphones recommended. Every episode is also in the podcast, so it rides out to Spotify and the podcast apps.</p>
        <p id="listen-progress" class="mt-2" style="color:var(--accent-violet-text);font-weight:600"></p>
        <p class="mt-3" style="display:flex;gap:10px;flex-wrap:wrap">
          ${pill(playlists.rumble, 'Radio on Rumble →')}
          ${pill(playlists.youtube, 'Radio on YouTube →')}
          ${pill(playlists.podcast, 'Podcast on Spotify →')}
          <a href="../network.html" style="border:1px solid #2C2150;border-radius:999px;padding:7px 16px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:14px">All podcast apps →</a>
        </p>
      </div>
      <div style="position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;margin-bottom:1.5rem">
        <img src="../images/radio-banner-1280.webp" srcset="../images/radio-banner-800.webp 800w, ../images/radio-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="eager" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Old-time radio</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">Turn the lights down and listen</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">${episodes.length} episode${episodes.length === 1 ? '' : 's'} so far — new ones land here first</span>
        </span>
      </div>
      <a href="../news/" style="display:block;position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;text-decoration:none;margin-bottom:1.5rem">
        <img src="../images/news-banner-1280.webp" srcset="../images/news-banner-800.webp 800w, ../images/news-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">News report</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">21st Memory News</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">The news they buried — reports from the remembering →</span>
        </span>
      </a>
      <a href="../listen/" style="display:block;position:relative;border:1px solid #2C2150;border-radius:16px;overflow:hidden;text-decoration:none;margin-bottom:1.5rem">
        <img src="../images/immersion-banner-1280.webp" srcset="../images/immersion-banner-800.webp 800w, ../images/immersion-banner-1280.webp 1280w" sizes="(max-width: 800px) 100vw, 1152px" alt="" width="1280" height="720" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:135px;object-fit:cover">
        <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:2rem 1.5rem 1rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
          <span style="display:block;color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Immersive audio</span>
          <strong style="display:block;color:#F3EFFF;font-size:clamp(20px,3vw,26px);letter-spacing:-.01em">21st Memory Immersion</strong>
          <span style="display:block;color:#CFC3F2;font-size:15px;margin-top:2px">Each topic heard from inside — voices, music and tone →</span>
        </span>
      </a>
      <section class="mb-10">
        <h2 class="text-xl md:text-2xl font-semibold mb-4">Episodes <span class="text-sm text-mem-dim font-normal">· in order</span></h2>
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        ${episodes.map(cardHTML).join('\n')}
        </div>
      </section>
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

const outPath = path.join(ROOT, 'radio', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Radio hub written → radio/index.html (${episodes.length} episode${episodes.length === 1 ? '' : 's'})`);
