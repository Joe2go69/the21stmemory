// Shared compact hub-list pieces (Joe, 2026-12-22): filter box +
// collapsible series groups. Rows themselves are per-hub (audio rows
// play in place, comic rows link to readers) but share .hub-row CSS
// in assets/css/main.css and assets/js/hub-filter.js.
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function filterHTML(label) {
  return `<div class="hub-filter" data-hub-filter>
        <input type="search" placeholder="${esc(label)}" aria-label="${esc(label)}" autocomplete="off" spellcheck="false">
        <button type="button" hidden>Clear</button>
      </div>
      <p class="hub-no-matches" hidden>No matches — try another word.</p>`;
}
function groupHTML(title, countLabel, open, inner) {
  return `<details class="hub-group"${open ? ' open' : ''}>
        <summary><h2>${esc(title)}</h2><span class="hub-group__count">${esc(countLabel)}</span><span class="hub-group__chev" aria-hidden="true">▾</span></summary>
        <div class="hub-rows">
        ${inner}
        </div>
      </details>`;
}
module.exports = { esc, filterHTML, groupHTML };

// Random-pick card (Joe, 2026-12-23): replaces the START HERE badge on the
// hub pages. Audio hubs play a random episode in place; the comics hub
// opens a random comic. Behaviour lives in assets/js/hub-random.js.
function randomCardHTML({ mode, sub, btn }) {
  return `<div class="random-card" data-random-card data-random-mode="${esc(mode)}">
      <div class="random-card__emblem" aria-hidden="true"><img src="../assets/images/random-die.svg" alt="" width="32" height="32" decoding="async"></div>
      <div class="random-card__text">
        <p class="random-card__eyebrow">Surprise me</p>
        <p class="random-card__title">Let the grid choose</p>
        <p class="random-card__sub">${esc(sub)}</p>
      </div>
      <button type="button" class="random-card__btn" data-random-go><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>${esc(btn)}</button>
    </div>
    `;
}
module.exports.randomCardHTML = randomCardHTML;

// Most-recent card (Joe, 2026-12-25): sits beside the random card in a
// .hub-spotlights pair on the hub pages and points at the hub's newest
// item (highest order in the hub's data). Audio hubs play it in place
// via hub-random.js (data-recent-embed matches the row's play button);
// the comics hub links straight to the reader.
function recentCardHTML({ title, sub, img, embed, href, btn }) {
  const thumb = img ? `<div class="recent-card__thumb"><img src="${esc(img)}" alt="" loading="lazy" decoding="async"></div>` : '';
  const action = href
    ? `<a class="recent-card__btn" href="${esc(href)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>${esc(btn)}</a>`
    : `<button type="button" class="recent-card__btn" data-recent-go data-recent-embed="${esc(embed)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>${esc(btn)}</button>`;
  return `<div class="recent-card" data-recent-card>
      ${thumb}
      <div class="recent-card__text">
        <p class="recent-card__eyebrow">Most recent</p>
        <p class="recent-card__title">${esc(title)}</p>
        <p class="recent-card__sub">${esc(sub)}</p>
      </div>
      ${action}
    </div>
    `;
}
module.exports.recentCardHTML = recentCardHTML;

// Spotlight pair wrapper: random card + most-recent card side by side
// (stacked on phones). Both cards live inside one grid so they share a row.
function spotlightsHTML(random, recent) {
  return `<div class="hub-spotlights">
      ${random}      ${recent}    </div>`;
}
module.exports.spotlightsHTML = spotlightsHTML;


// Random song cards + corner mini player (Joe, 2026-12-23; playlists,
// 2026-12-29): Listen hub only. Two cards share one mini player — the
// first draws from the full Soundtrack playlist on YouTube, the second
// from the 432 Hz playlist. The player reads the playlists themselves
// at runtime, so a song joins the draw by being added to the playlist
// (see the add-topic playbook, step 7) — no rebuild needed.
// Behaviour lives in assets/js/song-player.js.
function songCardHTML() {
  return `<div class="song-card" data-song-card data-song-playlist="PLa9Ptp346u_w">
      <div class="song-card__row">
        <div class="song-card__emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg></div>
        <div class="song-card__text">
          <p class="song-card__eyebrow">21st Memory Soundtrack</p>
          <p class="song-card__title">Play a random song</p>
          <p class="song-card__sub">One press starts a random song from the full Soundtrack playlist in a small corner player. It plays while you scroll through the hub, and when it ends the next one starts by itself. Every song on the playlist is in the draw.</p>
        </div>
        <button type="button" class="song-card__btn" data-song-go><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><span>Play a song</span></button>
      </div>
    </div>
    
      <div class="song-card" data-song-card data-song-playlist="PLG0PhPA4APwk">
      <div class="song-card__row">
        <div class="song-card__emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg></div>
        <div class="song-card__text">
          <p class="song-card__eyebrow">21st Memory Soundtrack — 432 Hz</p>
          <p class="song-card__title">Play a random 432 Hz song</p>
          <p class="song-card__sub">One press starts a random song from the 432 Hz playlist in a small corner player. It plays while you scroll through the hub, and when it ends the next one starts by itself. Only the 432 Hz songs are in this draw.</p>
        </div>
        <button type="button" class="song-card__btn" data-song-go><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><span>Play 432 Hz</span></button>
      </div>
    </div>
    `;
}
function miniPlayerHTML() {
  return `<div class="mini-player" data-mini hidden>
      <div class="mini-player__frame"><div data-mini-frame></div><img class="mini-player__poster" data-mini-poster alt="" aria-hidden="true"><button type="button" class="mini-player__tilebtn" data-mini-expand aria-label="Show or hide the video"></button></div>
      <div class="mini-player__bar">
        <div class="mini-player__now"><span>Now playing</span><strong data-mini-now></strong></div>
        <button type="button" class="mini-player__ctl" data-mini-pause aria-label="Pause or resume">⏸</button>
        <button type="button" class="mini-player__next" data-mini-next>Another one</button>
        <button type="button" class="mini-player__ctl mini-player__expandbtn" data-mini-expand aria-label="Show or hide the video"></button>
        <button type="button" class="mini-player__ctl" data-mini-close aria-label="Close player">✕</button>
      </div>
    </div>`;
}
module.exports.songCardHTML = songCardHTML;
module.exports.miniPlayerHTML = miniPlayerHTML;
