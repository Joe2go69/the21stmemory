/**
 * Builds the Living Truth Quizzes hub:
 *  - data/quizzes-index.json
 *  - Injects path cards and compact catalog shell into quizzes.html
 *
 * Run: node scripts/build-quizzes-hub.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const QUIZZES_DIR = path.join(ROOT, 'data', 'quizzes');
const INDEX_OUT = path.join(ROOT, 'data', 'quizzes-index.json');
const HUB_HTML = path.join(ROOT, 'quizzes.html');

/* Visual / reading order matches the Codex series cards. */
const SOURCE_ORDER = ['revelations', 'alice', 'breakdown', 'ascension', 'special-requests'];

const SOURCE_META = {
  alice: {
    id: 'alice',
    label: 'Alice',
    title: 'Following Alice in the Rabbit Hole',
    short: 'Start here',
    desc: 'Core rabbit-hole topics — density, history, control systems, and the path of remembering.',
    image: 'images/alice-codex-card-960.webp',
  },
  breakdown: {
    id: 'breakdown',
    label: 'Breakdown',
    title: 'Mega Breakdown Board Notes & Highlights',
    short: 'The final stages',
    desc: 'Board-note deep dives on the grid, timelines, and the architecture of the shift.',
    image: 'images/breakdown-codex-card-960.webp',
  },
  ascension: {
    id: 'ascension',
    label: 'Ascension',
    title: 'The Long-Awaited Ascension Process',
    short: 'The ascension process',
    desc: 'Crystal grid, three flashes, the portal, and the dual path of homecoming or sanctuary.',
    image: 'images/ascension-codex-card-960.webp',
  },
  revelations: {
    id: 'revelations',
    label: 'Revelations',
    title: 'A Brief Synopsis of Revelations',
    short: 'The six-part synopsis',
    desc: 'Physical existence, inversion, and the return of memory.',
    image: 'images/revelations-codex-card-960.webp',
  },
  'special-requests': {
    id: 'special-requests',
    label: 'Requests',
    title: 'Special Requests',
    short: 'By request',
    desc: 'Studies prepared by request, each with video, a written report, and a Living Truth quiz.',
    image: 'images/special-requests-codex-card-960.webp',
  },
};

function sourcesInOrder() {
  return SOURCE_ORDER.map((id) => SOURCE_META[id]).filter(Boolean);
}

const OVERVIEW_START = '<!-- QUIZZES-OVERVIEW-START -->';
const OVERVIEW_END = '<!-- QUIZZES-OVERVIEW-END -->';
const GRID_START = '<!-- QUIZZES-GRID-START -->';
const GRID_END = '<!-- QUIZZES-GRID-END -->';
const STATS_START = '<!-- QUIZZES-STATS-START -->';
const STATS_END = '<!-- QUIZZES-STATS-END -->';

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, '&#39;');
}

/**
 * Pre-order position of every topic in data/{source}-topics-index.json —
 * the same walk build-static-dives.js uses for dive prev/next — so
 * "Next in this path" follows the series rather than the alphabet.
 */
function topicTreeOrder(sourceId) {
  const file = path.join(ROOT, 'data', `${sourceId}-topics-index.json`);
  const order = new Map();
  if (!fs.existsSync(file)) return order;
  const walk = (items) => {
    for (const item of items || []) {
      if (item && item.id && !order.has(item.id)) order.set(item.id, order.size);
      if (item?.subtopics?.length) walk(item.subtopics);
    }
  };
  walk(JSON.parse(fs.readFileSync(file, 'utf8')).topics);
  return order;
}

function collectQuizzes() {
  const quizzes = [];
  if (!fs.existsSync(QUIZZES_DIR)) return quizzes;

  for (const sourceId of fs.readdirSync(QUIZZES_DIR)) {
    const sourceDir = path.join(QUIZZES_DIR, sourceId);
    if (!fs.statSync(sourceDir).isDirectory()) continue;
    const meta = SOURCE_META[sourceId] || {
      id: sourceId,
      label: sourceId,
      title: sourceId,
      short: '',
      desc: '',
    };

    const treeOrder = topicTreeOrder(sourceId);
    for (const file of fs.readdirSync(sourceDir).filter((f) => f.endsWith('.json'))) {
      const raw = JSON.parse(fs.readFileSync(path.join(sourceDir, file), 'utf8'));
      const id = raw.id || raw.topicId || file.replace(/\.json$/, '');
      const questionCount =
        raw.totalQuestions ||
        (Array.isArray(raw.questions) ? raw.questions.length : 0);
      const href = `quiz/${sourceId}/${id}.html`;
      const key = `${sourceId}/${id}`;

      const topicImageRel = `images/${sourceId}/${id}.webp`;
      const topicImage = fs.existsSync(path.join(ROOT, topicImageRel)) ? topicImageRel : undefined;

      quizzes.push({
        id,
        sourceId,
        sourceLabel: meta.label,
        sourceTitle: meta.title,
        sourceShort: meta.short,
        title: raw.title || raw.topicTitle || id,
        subtitle: raw.subtitle || raw.description || '',
        questionCount,
        href,
        diveHref: `dive/${sourceId}/${id}.html`,
        key,
        ...(topicImage ? { topicImage } : {}),
        ...(treeOrder.has(id) ? { order: treeOrder.get(id) } : {}),
      });
    }
  }

  quizzes.sort((a, b) => {
    if (a.sourceId !== b.sourceId) return a.sourceId.localeCompare(b.sourceId);
    return a.title.localeCompare(b.title);
  });

  return quizzes;
}

function renderPathCards(quizzes) {
  const cards = sourcesInOrder()
    .map((meta, cardIndex) => {
      const count = quizzes.filter((q) => q.sourceId === meta.id).length;
      const src960 = meta.image || '';
      const src640 = src960.replace(/-960\.webp$/, '-640.webp');
      const img = src960
        ? `<span class="source-card-media" style="background-color:#0F0A1F">
    <img src="${escapeAttr(src960)}" srcset="${escapeAttr(src640)} 640w, ${escapeAttr(src960)} 960w" sizes="(max-width: 720px) 100vw, 360px" alt="" class="source-card-img" width="960" height="523" ${cardIndex === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" />
    <span class="source-card-media-fade" aria-hidden="true"></span>
  </span>`
        : '';
      if (!count) {
        return `<a href="series-${escapeAttr(meta.id)}.html" class="memory-card content-card source-card series-card quiz-hub-path-card">
  ${img}
  <span class="source-card-body">
    <span class="card-label">${escapeHtml(meta.short)}</span>
    <h2 class="source-card-title">${escapeHtml(meta.title)}</h2>
    <p class="source-card-meta quiz-hub-path-card__count">Quizzes on the way</p>
    <span class="source-card-action card-action">Browse the series <span class="source-card-action-arrow" aria-hidden="true">→</span></span>
  </span>
</a>`;
      }
      const countLabel = `${count} ${count === 1 ? 'quiz' : 'quizzes'}`;
      return `<button type="button" class="memory-card content-card source-card series-card quiz-hub-path-card" data-quiz-path="${escapeAttr(meta.id)}" aria-controls="quiz-browse">
  ${img}
  <span class="source-card-body">
    <span class="card-label">${escapeHtml(meta.short)}</span>
    <h2 class="source-card-title">${escapeHtml(meta.title)}</h2>
    <p class="source-card-meta quiz-hub-path-card__count">${countLabel}</p>
    <span class="source-card-action card-action">Browse quizzes <span class="source-card-action-arrow" aria-hidden="true">→</span></span>
  </span>
</button>`;
    })
    .join('\n');

  return `<div class="quiz-hub-paths series-card-row" role="navigation" aria-label="Quiz paths">
${cards}
</div>`;
}

function renderOverview(quizzes) {
  return renderPathCards(quizzes);
}

function renderRow(quiz) {
  const searchBlob = [quiz.title, quiz.subtitle, quiz.sourceId, quiz.sourceLabel, quiz.sourceTitle, quiz.sourceShort]
    .join(' ')
    .toLowerCase();

  return `<a href="${escapeAttr(quiz.href)}" class="quiz-hub-row quiz-hub-card" role="listitem" data-source="${escapeAttr(quiz.sourceId)}" data-quiz-key="${escapeAttr(quiz.key)}" data-search="${escapeAttr(searchBlob)}">
  <span class="quiz-hub-row__body">
    <span class="quiz-hub-card__title quiz-hub-row__title">${escapeHtml(quiz.title)}</span>
    <span class="quiz-hub-card__meta quiz-hub-row__meta">
      <span class="quiz-hub-card__count quiz-hub-row__count">${quiz.questionCount} Q</span>
      <span class="quiz-hub-card__score quiz-hub-row__score" data-quiz-score hidden></span>
    </span>
  </span>
  <span class="quiz-hub-card__cta quiz-hub-row__cta">Open →</span>
</a>`;
}

function renderSourceSection(sourceId, quizzes) {
  const meta = SOURCE_META[sourceId] || {
    id: sourceId,
    label: sourceId,
    title: sourceId,
    short: '',
  };
  const rows = quizzes.map(renderRow).join('\n');
  return `<section class="quiz-hub-section" data-source-section="${escapeAttr(sourceId)}" id="quiz-source-${escapeAttr(sourceId)}">
  <header class="quiz-hub-section__head">
    <div>
      <p class="quiz-hub-section__eyebrow">${escapeHtml(meta.short || meta.label)}</p>
      <h2 class="quiz-hub-section__title">${escapeHtml(meta.title)}</h2>
      <p class="quiz-hub-section__meta"><span class="quiz-hub-section__count" data-section-count>${quizzes.length}</span> ${quizzes.length === 1 ? 'quiz' : 'quizzes'} in this transmission</p>
    </div>
    <span class="quiz-hub-section__chev" aria-hidden="true">▾</span>
    <a href="series-${escapeAttr(sourceId)}.html" class="quiz-hub-section__link">Browse topics →</a>
  </header>
  <div class="quiz-hub-section__grid" role="list">
${rows}
  </div>
</section>`;
}

function renderGroupedGrid(quizzes) {
  // Phase 3: catalog is lazy-loaded from quizzes-index.json (keeps hub HTML light).
  // Leave a lightweight shell so progressive enhancement / SEO still has structure hooks.
  void quizzes;
  return `<div class="quiz-hub-lazy-shell" data-quiz-lazy-shell>
  <p class="quiz-hub-lazy-note text-sm text-mem-muted">Loading catalog…</p>
</div>
<noscript>
  <p class="text-sm text-mem-muted mt-4">JavaScript is required to browse the full quiz catalog. You can also open <a href="data/quizzes-index.json">quizzes-index.json</a>.</p>
</noscript>`;
}

/** Stats strip removed — path cards + toolbar filters cover the same ground. */
function renderStats() {
  return '';
}

function injectBlock(html, start, end, content) {
  const startIdx = html.indexOf(start);
  const endIdx = html.indexOf(end);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Markers not found: ${start} … ${end}`);
  }
  return (
    html.slice(0, startIdx + start.length) +
    '\n' +
    content +
    '\n' +
    html.slice(endIdx)
  );
}

function ensureOverviewMarkers(html) {
  if (html.includes(OVERVIEW_START) && html.includes(OVERVIEW_END)) {
    return html;
  }
  // Insert overview markers after page-shell open / before stats
  const shell = 'page-shell page-shell--after-hero';
  const idx = html.indexOf(shell);
  if (idx === -1) {
    throw new Error('Could not find quiz hub page-shell to inject overview markers');
  }
  const afterOpen = html.indexOf('>', idx);
  if (afterOpen === -1) throw new Error('Malformed page-shell tag');
  const insertAt = afterOpen + 1;
  const block = `\n        ${OVERVIEW_START}\n        ${OVERVIEW_END}\n`;
  return html.slice(0, insertAt) + block + html.slice(insertAt);
}

function lintQuizzes() {
  // Fail the build on giveaway distractors (stock filler tails, endings
  // that only ever appear on wrong answers) and structural problems.
  const { lintCorpus } = require('./lib/quiz-quality');
  const failures = lintCorpus(ROOT);
  if (failures.length) {
    for (const f of failures.slice(0, 40)) console.error(`quiz lint: ${f}`);
    throw new Error(`Quiz lint failed with ${failures.length} issue(s). Run: node scripts/quiz-quality.js --lint`);
  }
  console.log('Quiz lint passed.');
}

function main() {
  lintQuizzes();
  const quizzes = collectQuizzes();
  const sources = sourcesInOrder().map((meta) => ({
    ...meta,
    count: quizzes.filter((q) => q.sourceId === meta.id).length,
  }));

  // Keep the previous generatedAt when nothing else in the index changed,
  // so a rebuild with no quiz changes leaves data/quizzes-index.json untouched.
  let generatedAt = new Date().toISOString();
  try {
    const previous = JSON.parse(fs.readFileSync(INDEX_OUT, 'utf8'));
    const strip = (o) => JSON.stringify({ ...o, generatedAt: undefined });
    if (previous.generatedAt && strip(previous) === strip({ ...previous, total: quizzes.length, sources, quizzes })) {
      generatedAt = previous.generatedAt;
    }
  } catch (_) {}
  const index = {
    generatedAt,
    total: quizzes.length,
    sources,
    quizzes,
  };
  fs.writeFileSync(INDEX_OUT, JSON.stringify(index, null, 2), 'utf8');
  console.log(`Wrote data/quizzes-index.json (${quizzes.length} quizzes)`);

  if (!fs.existsSync(HUB_HTML)) {
    console.warn('quizzes.html not found — index only');
    return;
  }

  let html = fs.readFileSync(HUB_HTML, 'utf8');
  html = ensureOverviewMarkers(html);
  html = injectBlock(html, OVERVIEW_START, OVERVIEW_END, renderOverview(quizzes));

  if (html.includes(STATS_START) && html.includes(STATS_END)) {
    html = injectBlock(html, STATS_START, STATS_END, renderStats());
  }

  html = injectBlock(html, GRID_START, GRID_END, renderGroupedGrid(quizzes));
  fs.writeFileSync(HUB_HTML, html, 'utf8');
  console.log(
    `Injected path cards + lazy catalog shell (${quizzes.length} quizzes in index, ${sources.length} sources) → quizzes.html`
  );
}

if (require.main === module) {
  main();
}

module.exports = { buildQuizzesHub: main, collectQuizzes };
