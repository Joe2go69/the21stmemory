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
const { filterHTML, groupHTML, randomCardHTML, recentCardHTML, spotlightsHTML } = require('./lib/hub-list');

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radio.json'), 'utf8'));
const playlists = data.playlists || {};
const episodes = (data.episodes || []).slice().sort((a, b) => (a.order || 999) - (b.order || 999));
const recent = episodes[episodes.length - 1];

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
  return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">${label}</a>`;
}
function cardHTML(ep, i) {
  const cover = ep.cover_image
    ? `<img src="${ASSET_BASE}${esc(ep.cover_image)}" alt="Cover of ${esc(ep.title)}" class="immersive-card__cover rounded-md" loading="lazy" decoding="async">`
    : '';
  return `<div class="immersive-hub-card flex flex-row gap-4 items-start p-4 rounded-md" data-immersive-title="${esc(ep.title)}" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-violet)">
          <button type="button" class="immersive-card__cover-wrap shrink-0" data-immersive-play data-embed="${esc(ep.embed_url)}" data-title="${esc(ep.title)}" aria-label="Play radio episode: ${esc(ep.title)}">
            ${cover}
            <span class="immersive-card__play" aria-hidden="true">▶</span>
            ${ep.duration ? `<span class="immersive-card__duration">${esc(ep.duration)}</span>` : ''}
          </button>
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-violet-text)">Radio #${i + 1}</span> — ${esc(ep.title)}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${ep.duration ? esc(ep.duration) + ' · ' : ''}${ep.series ? esc(ep.series) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Listened</span></p>
            ${ep.blurb ? `<p class="text-sm mt-1" style="color:var(--text-secondary)">${esc(ep.blurb)}</p>` : ''}
            <p class="mt-2 flex flex-wrap gap-3 items-center">
              ${ep.source && ep.topic_id ? `<a href="${ASSET_BASE}dive/${esc(ep.source)}/${esc(ep.topic_id)}.html" style="color:var(--accent-violet-text);font-weight:600">Open topic →</a>` : ''}
              ${ep.watch_url ? `<a href="${esc(ep.watch_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-violet-text);font-weight:600">Watch on Rumble →</a>` : ''}
            </p>
          </div>
        </div>`;
}

function tileHTML(n) {
  return `<span class="hub-tile" style="background:linear-gradient(135deg,#B45309,#78350F)"><span class="hub-tile__num">${n}</span></span>`;
}
function rowHTML(ep, i) {
  const cover = tileHTML(i + 1);
  const search = `Radio ${ep.series || ''} ${ep.title}`.toLowerCase();
  return `<div class="immersive-hub-card hub-row" data-immersive-title="${esc(ep.title)}" data-hub-search="${esc(search)}">
          <div class="hub-row__main">
            <button type="button" class="hub-row__thumb immersive-card__cover-wrap" data-immersive-play data-embed="${esc(ep.embed_url)}" data-title="${esc(ep.title)}" aria-label="Play radio episode: ${esc(ep.title)}">${cover}<span class="hub-row__thumb-play" aria-hidden="true">▶</span></button>
            <div class="hub-row__body">
              <h3 class="hub-row__title"><span class="hub-row__num">Radio #${i + 1}</span> — ${esc(ep.title)}</h3>
              <span class="hub-row__meta">${ep.duration ? esc(ep.duration) + ' · ' : ''}${ep.series ? esc(ep.series) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:8px;color:#7ee2a8;font-weight:600">✓ Listened</span></span>
            </div>
            ${ep.source && ep.topic_id ? `<a class="hub-row__topic" href="${ASSET_BASE}dive/${esc(ep.source)}/${esc(ep.topic_id)}.html">Topic →</a>` : ''}
            <button type="button" class="hub-row__play immersive-card__cta" data-immersive-play data-embed="${esc(ep.embed_url)}" data-title="${esc(ep.title)}" aria-label="Play ${esc(ep.title)}">▶</button>
          </div>
        </div>`;
}

// Compact format cards in one row (Joe, 2026-12-22): News / Radio /
// Immersion / Soundtrack as small image cards beside each other instead
// of stacked full-width banners. Current page's card is marked, not a link.
function formatCard(c) {
  const border = c.current ? 'border:2px solid var(--accent-violet-bright)' : 'border:1px solid #2C2150';
  const inner = `<img src="../images/${c.img}-800.webp" srcset="../images/${c.img}-800.webp 800w, ../images/${c.img}-1280.webp 1280w" sizes="(max-width: 760px) 100vw, 380px" alt="" width="800" height="450" loading="lazy" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
          <span style="position:absolute;left:0;right:0;bottom:0;display:block;padding:1.6rem 1rem .8rem;background:linear-gradient(transparent,rgba(15,10,31,.94) 60%)">
            <span style="display:block;color:#B7A6E8;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">${c.eyebrow}${c.current ? ' · You\'re here' : ''}</span>
            <strong style="display:block;color:#F3EFFF;font-size:18px;letter-spacing:-.01em;line-height:1.25">${c.title}</strong>
            <span style="display:block;color:#CFC3F2;font-size:13px;margin-top:2px;line-height:1.4">${c.line}</span>
          </span>`;
  const style = `display:block;position:relative;${border};border-radius:16px;overflow:hidden;height:132px`;
  return c.current
    ? `<div style="${style}" aria-current="page">${inner}</div>`
    : `<a href="${c.href}"${c.external ? ' target="_blank" rel="noopener noreferrer"' : ''} style="${style};text-decoration:none">${inner}</a>`;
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
    <title>21st Memory Radio — Old-Time Radio Dramas | 21st Memory</title>
    <meta name="description" content="21st Memory Radio — old-time radio dramas from inside the Great Remembering. Voices in the dark, carrying what the reports explain. Headphones on.">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${BASE_URL}/radio/">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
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
        <h1 class="page-hero-title--dive">21st Memory Radio</h1>
        <p class="text-mem-dim mt-3">Old-time radio dramas from inside the Great Remembering — voices in the dark, carrying what the reports explain. Press play right on the card, headphones recommended. Every episode is also in the podcast, so it rides out to Spotify and the podcast apps.</p>
        <p id="listen-progress" class="mt-2" style="color:var(--accent-violet-text);font-weight:600"></p>
        <p class="mt-3" style="display:flex;gap:10px;flex-wrap:wrap">
          ${pill(playlists.rumble, 'Radio on Rumble →')}
          ${pill(playlists.youtube, 'Radio on YouTube →')}
          ${pill(playlists.podcast, 'Podcast on Spotify →')}
          <a href="../network.html" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">All podcast apps →</a>
        </p>
      </div>
      ${formatRow([
        { img: 'news-banner', eyebrow: '📰 News report', title: '21st Memory News', line: 'The news they buried →', href: '../news/' },
        { img: 'radio-banner', eyebrow: '📻 Old-time radio', title: 'Turn the lights down and listen', line: `${episodes.length} episode${episodes.length === 1 ? '' : 's'} so far — new ones land here first`, current: true },
        { img: 'immersion-banner', eyebrow: '🌊 Immersive audio', title: '21st Memory Immersion', line: 'Each topic heard from inside →', href: '../listen/' },
      ])}
      ${spotlightsHTML(randomCardHTML({ mode: 'audio', sub: 'Plays a random radio show from this page. No choosing \u2014 just press it and listen.', btn: 'Play random' }), recentCardHTML({ title: recent.title, sub: (recent.series ? recent.series + ' \u00b7 ' : '') + 'Radio' + (recent.duration ? ' \u00b7 ' + recent.duration : ''), img: recent.cover_image ? ASSET_BASE + recent.cover_image : '', embed: recent.embed_url, btn: 'Play' }))}
      <div data-hub-list>
      ${episodes.length > 2 ? filterHTML('Filter episodes…') : ''}
      ${episodes.length ? groupHTML('Episodes', episodes.length + ' episode' + (episodes.length === 1 ? '' : 's') + ', in order', true, episodes.map((ep, i) => rowHTML(ep, i)).join('\n')) : ''}
      </div>
    </div>
    </main>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js?v=15" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-filter.js?v=1" defer></script>
    <script src="${ASSET_BASE}assets/js/listen-marks.js?v=2" defer></script>
    <script src="${ASSET_BASE}assets/js/immersive-audio.js?v=3" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-random.js?v=2" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'radio', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Radio hub written → radio/index.html (${episodes.length} episode${episodes.length === 1 ? '' : 's'})`);
