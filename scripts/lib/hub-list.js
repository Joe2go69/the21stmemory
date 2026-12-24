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

// Random song card + corner mini player (Joe, 2026-12-23): Listen hub
// only. The player draws from data/soundtrack.json at runtime, so new
// songs join the draw by updating that file alone — no rebuild needed.
// Behaviour lives in assets/js/song-player.js.
function songCardHTML(listUrl) {
  return `<div class="song-card" data-song-card data-song-list="${esc(listUrl)}">
      <div class="song-card__row">
        <div class="song-card__emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg></div>
        <div class="song-card__text">
          <p class="song-card__eyebrow">21st Memory Soundtrack</p>
          <p class="song-card__title">Play a random song</p>
          <p class="song-card__sub">One press starts a random song in a small corner player. It plays while you scroll through the hub, and when it ends the next one starts by itself. Every song in the soundtrack is in the draw.</p>
        </div>
        <button type="button" class="song-card__btn" data-song-go><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><span>Play a song</span></button>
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
