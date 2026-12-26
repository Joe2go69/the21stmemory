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
const { filterHTML, groupHTML, randomCardHTML, recentCardHTML, spotlightsHTML, songCardHTML, miniPlayerHTML } = require('./lib/hub-list');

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
const recent = items.reduce((a, b) => ((b.order || 0) > (a.order || 0) ? b : a), items[0]);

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
  return `<div class="immersive-hub-card flex flex-row gap-4 items-start p-4 rounded-md" data-immersive-title="${esc(c.title)}" style="background:var(--surface-fill-elevated);border:1px solid var(--accent-violet)">
          <button type="button" class="immersive-card__cover-wrap shrink-0" data-immersive-play data-embed="${esc(c.embed)}" data-title="${esc(c.title)}" aria-label="Play Immersion episode: ${esc(c.title)}">
            ${cover}
            <span class="immersive-card__play" aria-hidden="true">▶</span>
            ${c.duration ? `<span class="immersive-card__duration">${esc(c.duration)}</span>` : ''}
          </button>
          <div class="min-w-0">
            <h3 class="text-base md:text-lg font-semibold"><span style="color:var(--accent-violet-text)">${c.series} #${c.number}</span> — ${esc(c.title)}</h3>
            <p class="text-sm text-mem-dim mt-0.5">${c.duration ? esc(c.duration) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:10px;color:#7ee2a8;font-weight:600">✓ Listened</span></p>
            ${c.blurb ? `<p class="text-sm mt-1" style="color:var(--text-secondary)">${esc(c.blurb)}</p>` : ''}
            <p class="mt-2 flex flex-wrap gap-3 items-center">
              <a href="${ASSET_BASE}dive/${c.sourceId}/${c.topicId}.html" style="color:var(--accent-violet-text);font-weight:600">Open topic →</a>
            </p>
          </div>
        </div>`;
}

const TILE_COLORS = {
  alice: ['#8B3DFF', '#5B21B6'],
  breakdown: ['#D97706', '#92400E'],
  revelations: ['#6366F1', '#3730A3'],
  ascension: ['#0D9488', '#115E59'],
  'special-requests': ['#E11D63', '#9F1239'],
  'mind-map': ['#7C3AED', '#4C1D95'],
};
function tileHTML(c) {
  const [a, b] = TILE_COLORS[c.sourceId] || ['#7C3AED', '#4C1D95'];
  return `<span class="hub-tile" style="background:linear-gradient(135deg,${a},${b})"><span class="hub-tile__num">${c.number}</span></span>`;
}
function rowHTML(c) {
  const cover = tileHTML(c);
  const search = `${c.series} ${c.title}`.toLowerCase();
  return `<div class="immersive-hub-card hub-row" data-immersive-title="${esc(c.title)}" data-hub-search="${esc(search)}">
          <div class="hub-row__main">
            <button type="button" class="hub-row__thumb immersive-card__cover-wrap" data-immersive-play data-embed="${esc(c.embed)}" data-title="${esc(c.title)}" aria-label="${c.number} Play Immersion episode: ${esc(c.title)}">${cover}<span class="hub-row__thumb-play" aria-hidden="true">▶</span></button>
            <div class="hub-row__body">
              <h3 class="hub-row__title"><span class="hub-row__num">${c.series} #${c.number}</span> — ${esc(c.title)}</h3>
              <span class="hub-row__meta">${c.duration ? esc(c.duration) + ' · ' : ''}captioned<span class="immersive-listened-mark" style="display:none;align-items:center;gap:4px;margin-left:8px;color:#7ee2a8;font-weight:600">✓ Listened</span></span>
            </div>
            <a class="hub-row__topic" href="${ASSET_BASE}dive/${c.sourceId}/${c.topicId}.html">Topic →</a>
            <button type="button" class="hub-row__play immersive-card__cta" data-immersive-play data-embed="${esc(c.embed)}" data-title="${esc(c.title)}" aria-label="Play ${esc(c.title)}">▶</button>
          </div>
        </div>`;
}
let groupIndex = 0;
const sections = SERIES_ORDER
  .map((sourceId) => {
    const list = items.filter((c) => c.sourceId === sourceId);
    const total = items.filter((c) => c.sourceId === sourceId).length;
    if (!total) return '';
    const open = groupIndex++ === 0;
    return groupHTML(list[0].series, `${total} Immersion episode${total === 1 ? '' : 's'}, in order`, open, list.map(rowHTML).join('\n'));
  })
  .join('\n');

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
    <title>Listen — 21st Memory Immersion | 21st Memory</title>
    <meta name="description" content="21st Memory Immersion — immersive audio from The 21st Memory — voices, music and tone inside each topic. Headphones on, listen inside.">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="canonical" href="${BASE_URL}/listen/">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${BASE_URL}/listen/">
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
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=48" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=48">
</head>
<body class="cosmic-bg page-interior">
    <a href="#main" class="skip-link">Skip to content</a>
    ${navbarHTML}
    <main id="main">
    <div class="max-w-6xl mx-auto px-6 page-shell">
      <div class="mt-6 mb-8">
        <h1 class="page-hero-title--dive">Listen</h1>
        <p class="text-mem-dim mt-3">Every topic, heard from inside — voices, music and tone carrying what the report explains. Press play on any episode; headphones recommended.</p>
        <p id="listen-progress" class="mt-2" style="color:var(--accent-violet-text);font-weight:600"></p>
        <p class="mt-3" style="display:flex;gap:10px;flex-wrap:wrap">
          <a href="https://open.spotify.com/show/02Z4eZIUCpXQ2bxVT1mLcQ" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">Podcast on Spotify →</a>
          <a href="../network.html" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">All podcast apps →</a>
          <a href="https://rumble.com/playlists/GKeyWuQMrb8" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">Immersion on Rumble →</a>
          <a href="https://www.youtube.com/playlist?list=PLZKlUuYRWYmA" target="_blank" rel="noopener noreferrer" style="border:1px solid #2C2150;border-radius:999px;padding:7px 12px;color:#CDBFFF;text-decoration:none;font-weight:600;font-size:13px">Immersion on YouTube — dubbed in multiple languages →</a>
        </p>
      </div>
      ${formatRow([
        { img: 'soundtrack-banner', eyebrow: '🎵 Soundtrack', title: '21st Memory Soundtrack', line: 'Songs of the Great Remembering — YouTube ▶', href: 'https://www.youtube.com/playlist?list=PLa9Ptp346u_w', external: true },
        { img: 'radio-banner', eyebrow: '📻 Old-time radio', title: '21st Memory Radio', line: 'Radio dramas — turn the lights down →', href: '../radio/' },
        { img: 'news-banner', eyebrow: '📰 News report', title: '21st Memory News', line: 'The news they buried →', href: '../news/' },
      ])}
      ${spotlightsHTML(randomCardHTML({ mode: 'audio', sub: 'Plays a random immersion from this page. No choosing \u2014 just press it and listen.', btn: 'Play random' }), recentCardHTML({ title: recent.title, sub: recent.series + ' \u00b7 Immersion' + (recent.duration ? ' \u00b7 ' + recent.duration : ''), img: ASSET_BASE + 'images/immersion-banner-800.webp', embed: recent.embed, btn: 'Play' }))}
      ${songCardHTML(ASSET_BASE + 'data/soundtrack.json')}
      <div data-hub-list>
      ${items.length > 2 ? filterHTML('Filter episodes…') : ''}
      ${sections || `<p class="text-mem-dim mb-12">No Immersion episodes yet — the first one is on its way.</p>`}
      </div>
    </div>
    </main>
    ${miniPlayerHTML()}

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js?v=15" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-filter.js?v=1" defer></script>
    <script src="${ASSET_BASE}assets/js/listen-marks.js?v=2" defer></script>
    <script src="${ASSET_BASE}assets/js/immersive-audio.js?v=3" defer></script>
    <script src="${ASSET_BASE}assets/js/hub-random.js?v=2" defer></script>
    <script src="${ASSET_BASE}assets/js/song-player.js?v=6" defer></script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'listen', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Listen hub written → listen/index.html (${items.length} immersive audio${items.length === 1 ? '' : 's'})`);
