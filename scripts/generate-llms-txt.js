/**
 * llms.txt — the plain-text map of the site for AI crawlers, with live counts.
 * Counts come from data/archive-stats.json, data/{series}-stats.json, the
 * topic content files (comics, immersion audio, radio, news) and the quiz and
 * book files, so the numbers never go stale. Part of npm run build.
 *
 * Run: node scripts/generate-llms-txt.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://21stmemory.com';
const json = (rel, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; }
};

const BLURBS = {
  revelations: 'soul architecture, the simulation field, the parasitic farm, resets.',
  alice: 'hidden history, resets, giants, the Amnesia Vortex, awakening.',
  breakdown: 'board notes, grid systems, parasite mechanics, the homecoming.',
  ascension: 'the crystal grid, the three flashes, the portal.',
  'special-requests': 'topics decoded on request.'
};
const ORDER = ['mind-map', 'revelations', 'alice', 'breakdown', 'ascension', 'special-requests'];

function countMedia() {
  const counts = { comics: 0, listen: 0, radio: 0, news: 0 };
  const { sources } = json('data/sources.json', { sources: [] });
  for (const { id } of sources) {
    const dir = path.join(ROOT, 'data', id + '-topics');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const t = json(path.join('data', id + '-topics', f), {});
      if (t.comic && t.comic.reader_href && fs.existsSync(path.join(ROOT, t.comic.reader_href))) counts.comics++;
      if (t.immersive_audio && t.immersive_audio.embed_url) counts.listen++;
      if (t.old_time_radio && t.old_time_radio.embed_url) counts.radio++;
      if (t.news && t.news.embed_url) counts.news++;
    }
  }
  return counts;
}

function countQuizzes() {
  let n = 0;
  const dir = path.join(ROOT, 'quiz');
  for (const s of fs.readdirSync(dir)) {
    const sub = path.join(dir, s);
    if (s.startsWith('_') || !fs.statSync(sub).isDirectory()) continue;
    n += fs.readdirSync(sub).filter((f) => f.endsWith('.html') && !f.startsWith('_')).length;
  }
  return n;
}

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

function main() {
  const stats = json('data/archive-stats.json', { sources: 6, live: 0, total: 0 });
  const { sources } = json('data/sources.json', { sources: [] });
  const byId = Object.fromEntries(sources.map((s) => [s.id, s]));
  const media = countMedia();
  const quizzes = countQuizzes();
  const books = fs.existsSync(path.join(ROOT, 'books')) ? fs.readdirSync(path.join(ROOT, 'books')).filter((f) => f.endsWith('.pdf')).length : 0;
  const comingSoon = Math.max(0, stats.total - stats.live);

  const series = ORDER.filter((id) => byId[id]).map((id) => {
    const s = json('data/' + id + '-stats.json', { live: 0, total: 0 });
    const url = BASE + '/series-' + id + '.html';
    if (id === 'mind-map') {
      return '- [' + byId[id].title + '](' + url + '): the whole record as one tree — ' + s.total + ' nodes mapped, eleven main limbs; reports coming soon.';
    }
    const soon = s.total - s.live;
    return '- [' + byId[id].title + '](' + url + '): ' + plural(s.live, 'topic') + ' ready' + (soon > 0 ? ' (' + soon + ' coming soon)' : '') + ' — ' + (BLURBS[id] || '');
  });

  const out = [
    '# 21st Memory',
    '',
    '> A free companion archive of the Thalon Thor / Christian21 transmissions — the Great Remembering. ' +
      stats.live + ' topics ready to read across ' + stats.sources + ' series (' + comingSoon + ' more mapped and coming soon), each with a report, infographic, slide deck, videos and a 25-question quiz. ' +
      'No religion, no finance, no gatekeeping. Everything is free to read at 21stmemory.com. The original transmission is the final word.',
    '',
    '## Key pages',
    '',
    '- [Home](' + BASE + '/): The Great Remembering Has Begun — start here.',
    '- [Codex](' + BASE + '/codex.html): The full topic archive, all ' + stats.sources + ' series.',
    ...series,
    '- [Quizzes](' + BASE + '/quizzes.html): ' + quizzes + ' Living Truth quizzes, 25 questions each, one per topic.',
    '- [Comics](' + BASE + '/comics/): ' + plural(media.comics, 'comic') + ', in story order, each with its own reader.',
    '- [Listen](' + BASE + '/listen/): 21st Memory Immersion — immersive audio inside ' + plural(media.listen, 'topic') + '.',
    '- [Radio](' + BASE + '/radio/): old-time radio dramas from ' + plural(media.radio, 'topic') + '.',
    '- [News](' + BASE + '/news/): news reports from ' + plural(media.news, 'topic') + '.',
    '- [Books](' + BASE + '/books.html): ' + books + ' free Codex books — the PDF and EPUB are free to download.',
    '- [Network](' + BASE + '/network.html): Where to find 21st Memory — video, podcast, social and archive channels.',
    '- [Source](' + BASE + '/source.html): The original transmissions at christian21.com.',
    '- [Support](' + BASE + '/support.html): How to support the work.',
    '- [Privacy](' + BASE + '/privacy.html): What the site collects (Google Analytics visit counts) and what it never does.',
    '',
    '## Sitemaps',
    '',
    '- [XML sitemap](' + BASE + '/sitemap.xml): Every live page.',
    '- [Video sitemap](' + BASE + '/sitemap-video.xml): Every video on the site.',
    '',
    '## Note',
    '',
    '- The archive presents the record as fact, decoded from the original transmissions. When citing, quote the site and point readers to the original transmission at christian21.com as the final word.',
    ''
  ].join('\n');

  const file = path.join(ROOT, 'llms.txt');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (previous !== out) fs.writeFileSync(file, out);
  console.log('llms.txt ' + (previous === out ? 'unchanged' : 'written') + ': ' + stats.live + ' live topics, ' + quizzes + ' quizzes, ' + media.comics + ' comics');
}

main();
