// Story order of every comic, matching the Comics hub:
// series order (Alice, Mega Breakdown, …), then comic.order, then title.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SERIES_ORDER = ['alice', 'breakdown', 'ascension', 'revelations', 'special-requests'];
const SERIES_SHORT = {
  alice: 'Alice',
  breakdown: 'Mega Breakdown',
  ascension: 'Ascension',
  revelations: 'Revelations',
  'special-requests': 'Special Requests',
};

function listComicsInStoryOrder() {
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
        readerHref: topic.comic.reader_href.replace(/^\//, ''),
        order: topic.comic.order || 999,
      });
    }
  }
  comics.sort((a, b) =>
    SERIES_ORDER.indexOf(a.sourceId) - SERIES_ORDER.indexOf(b.sourceId) ||
    a.order - b.order || a.title.localeCompare(b.title));
  const perSeries = {};
  for (const c of comics) {
    perSeries[c.sourceId] = (perSeries[c.sourceId] || 0) + 1;
    c.number = perSeries[c.sourceId];
  }
  return comics;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Previous / next comic navigation for one reader page (readerHref like "comics/x.html"). */
function renderComicChain(readerHref, assetBase = '../') {
  const comics = listComicsInStoryOrder();
  const key = String(readerHref).replace(/^\//, '');
  const i = comics.findIndex((c) => c.readerHref === key);
  if (i < 0) return '';
  const prev = comics[i - 1];
  const next = comics[i + 1];
  const hrefOf = (c) => `${assetBase}${c.readerHref}`;
  const name = (c) => `${esc(c.series)} #${c.number} — ${esc(c.title)}`;
  const prevHTML = prev
    ? `<a href="${esc(hrefOf(prev))}" class="topic-prev-next__link topic-prev-next__link--prev comic-chain__link" rel="prev">
        <span class="topic-prev-next__text"><span class="topic-prev-next__label">← Previous comic</span><span class="topic-prev-next__title">${name(prev)}</span></span>
      </a>`
    : `<a href="${assetBase}comics/" class="topic-prev-next__link topic-prev-next__link--prev comic-chain__link">
        <span class="topic-prev-next__text"><span class="topic-prev-next__label">Start of the comics</span><span class="topic-prev-next__title">All comics</span></span>
      </a>`;
  const nextHTML = next
    ? `<a href="${esc(hrefOf(next))}" class="topic-prev-next__link topic-prev-next__link--next comic-chain__link" rel="next">
        <span class="topic-prev-next__text"><span class="topic-prev-next__label">${next.sourceId !== comics[i].sourceId ? `Next series · Next comic` : 'Next comic'} →</span><span class="topic-prev-next__title">${name(next)}</span></span>
      </a>`
    : `<a href="${assetBase}comics/" class="topic-prev-next__link topic-prev-next__link--next comic-chain__link">
        <span class="topic-prev-next__text"><span class="topic-prev-next__label">Last comic in story order →</span><span class="topic-prev-next__title">Back to all comics</span></span>
      </a>`;
  return `<nav class="topic-prev-next comic-chain" aria-label="Comic navigation">${prevHTML}${nextHTML}</nav>`;
}

module.exports = { listComicsInStoryOrder, renderComicChain };
