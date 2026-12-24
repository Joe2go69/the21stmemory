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
      <div class="random-card__emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg></div>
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
