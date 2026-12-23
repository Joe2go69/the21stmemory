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
