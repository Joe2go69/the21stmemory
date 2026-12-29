#!/usr/bin/env node
/**
 * Static pre-rendering for the hub pages and quiz pages (Dec 24 plan item 4.1).
 *
 * Writes real, crawlable HTML into pages that otherwise only fill in with
 * JavaScript, so search engines, link previews and readers without JavaScript
 * see the archive:
 *
 *   codex.html          archive stats, Recently added, and a full topic index
 *                       (every series, every topic; the index shows only when
 *                       JavaScript is off, the interactive Codex is unchanged)
 *   series-*.html       the full series header and topic tree, byte-for-byte the
 *                       markup assets/js/topics.js paints (see lib/topics-page-renderer)
 *   quizzes.html        the full quiz catalog (one link per quiz), shown in the
 *                       catalog view and whenever JavaScript is off
 *   quiz/{series}/*.html  title, description, topic link and all 25 questions
 *                       with options, the correct answer and its explanation
 *                       (inside <details>); hidden once quiz.js starts
 *
 * Idempotent: every block sits between marker comments and is rewritten in
 * place. Safe to re-run any time topics or quizzes change.
 *
 *   node scripts/prerender-static.js            # all pages
 *   node scripts/prerender-static.js --check    # exit 1 if any page is stale
 *
 * Runs at the end of `npm run build`, and from scripts/install.js after a
 * topic or quiz install.
 */
const fs = require('fs');
const { decodeEntities } = require('./lib/report-sections');
const path = require('path');
const { renderSeriesPage } = require('./lib/topics-page-renderer');
const { topicSrcset } = require('./lib/image-variants');

const ROOT = path.join(__dirname, '..');
const CHECK = process.argv.includes('--check');
// Runs while the parser is still inside #topics-container, before first paint of
// anything below and before the deferred topics.js: on phones, swap in the tree
// topics.js would paint on a phone (limbs collapsed), so nothing shifts later.
const MOBILE_SWAP_SCRIPT = `<script data-prerender-mobile-swap>(function(){var s=document.currentScript,c=s.parentNode;if(window.matchMedia&&matchMedia("(max-width: 767px)").matches){var d=c.querySelector(':scope > [data-tree-variant="desktop"]'),t=c.querySelector(':scope > template[data-tree-variant="mobile"]');if(d&&t){d.replaceWith(t.content.cloneNode(true));}if(t)t.remove();}else{var m=c.querySelector(':scope > template[data-tree-variant="mobile"]');if(m)m.remove();var k=c.querySelector(':scope > [data-tree-variant="desktop"]');if(k){while(k.firstChild)c.insertBefore(k.firstChild,k);k.remove();}}s.remove();})()</script>`;
const SERIES = ['alice', 'revelations', 'ascension', 'breakdown', 'special-requests', 'mind-map'];
const CODEX_RANK = ['alice', 'revelations', 'ascension', 'breakdown', 'special-requests', 'mind-map'];

const stale = [];
let written = 0;

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function save(rel, before, after) {
  if (before === after) return;
  if (CHECK) { stale.push(rel); return; }
  fs.writeFileSync(path.join(ROOT, rel), after, 'utf8');
  written += 1;
}
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function readJson(rel) { return JSON.parse(read(rel)); }

const QUIZ_STATIC_START = '<!-- prerender:quiz-static:start -->';
const QUIZ_STATIC_END = '<!-- prerender:quiz-static:end -->';

// Index just after the closing </div> of #quiz-root. Nested divs inside the
// hero count, so a CRLF page cannot match an earlier </div> in the footer.
function endOfQuizRoot(html) {
  const open = html.indexOf('<div id="quiz-root"');
  if (open === -1) return -1;
  let i = html.indexOf('>', open);
  if (i === -1) return -1;
  i += 1;
  let depth = 1;
  while (depth > 0 && i < html.length) {
    const nextOpen = html.indexOf('<div', i);
    const nextClose = html.indexOf('</div>', i);
    if (nextClose === -1) return -1;
    const openIsDiv = nextOpen !== -1 && nextOpen < nextClose
      && (html[nextOpen + 4] === '>' || /\s/.test(html[nextOpen + 4] || ''));
    if (openIsDiv) {
      depth += 1;
      i = nextOpen + 4;
    } else {
      depth -= 1;
      i = nextClose + 6;
    }
  }
  return depth === 0 ? i : -1;
}

function removeQuizStaticBlock(html) {
  const s = html.indexOf(QUIZ_STATIC_START);
  const e = html.indexOf(QUIZ_STATIC_END, s);
  if (s === -1 || e === -1) return html;
  let end = e + QUIZ_STATIC_END.length;
  if (html[end] === '\r') end += 1;
  if (html[end] === '\n') end += 1;
  const lineStart = html.lastIndexOf('\n', s) + 1;
  return html.slice(0, lineStart) + html.slice(end);
}

// Markers belong on the line after #quiz-root. A Windows checkout stores the
// quiz template as CRLF, while the shared footer is LF, so a search for the
// first "</div>\n" used to land inside the footer.
function ensureQuizStaticMarkers(html) {
  const footer = html.indexOf('<footer class="site-footer">');
  const marker = html.indexOf(QUIZ_STATIC_START);
  if (marker !== -1 && footer !== -1 && marker > footer) html = removeQuizStaticBlock(html);
  if (html.includes(QUIZ_STATIC_START)) return html;
  const rootEnd = endOfQuizRoot(html);
  if (rootEnd < 0) return null;
  let at = rootEnd;
  if (html[at] === '\r') at += 1;
  if (html[at] === '\n') at += 1;
  const nl = html.includes('\r\n') ? '\r\n' : '\n';
  return html.slice(0, at) + `    ${QUIZ_STATIC_START}${QUIZ_STATIC_END}${nl}` + html.slice(at);
}

/** Replace (or insert) the block between markers. */
function putBlock(html, name, content, insertBefore) {
  const start = `<!-- prerender:${name}:start -->`;
  const end = `<!-- prerender:${name}:end -->`;
  const block = `${start}${content}${end}`;
  const i = html.indexOf(start);
  if (i !== -1) {
    const j = html.indexOf(end, i);
    if (j === -1) throw new Error(`Missing ${end}`);
    return html.slice(0, i) + block + html.slice(j + end.length);
  }
  if (!insertBefore) throw new Error(`Markers for ${name} not found`);
  const k = html.indexOf(insertBefore);
  if (k === -1) throw new Error(`Insert point not found for ${name}: ${insertBefore}`);
  return html.slice(0, k) + block + '\n' + html.slice(k);
}

const NOJS_STYLE = {
  codex: `<noscript data-prerender-nojs><style>
.codex-topic-index{margin-top:2.5rem;padding:1.5rem 1.25rem;border:1px solid #2C2150;border-radius:16px;background:#140E2A}
.codex-topic-index__lead{color:#A99BCB;font-size:.95rem;margin:.25rem 0 1rem}
.codex-topic-index__series{margin-top:1.5rem}
.codex-topic-index__series h3{font-size:1.15rem;font-weight:600;color:#F3EFFF;margin:0 0 .5rem}
.codex-topic-index__series h3 a{color:#F3EFFF;text-decoration:none}
.codex-topic-index__meta{color:#A99BCB;font-size:.85rem;font-weight:500;margin-left:.35rem}
.codex-topic-index ul{list-style:none;margin:0;padding-left:1rem;border-left:1px solid rgba(124,58,237,.25)}
.codex-topic-index li{margin:.3rem 0;line-height:1.45}
.codex-topic-index li a{color:#D9CFFF;text-decoration:none}
.codex-topic-index li a:hover,.codex-topic-index li a:focus-visible{text-decoration:underline}
.codex-topic-index li span{color:#CFC3F2}
.codex-topic-index__soon{color:#8F81B8;font-size:.85em}
</style></noscript>`,
  series: `<noscript data-prerender-nojs><style>
/* Without JavaScript the disclosure buttons cannot open, so show every limb. */
.topic-category-body[hidden]{display:block!important}
.topic-section-children{max-height:none!important;opacity:1!important}
.topic-category-disclosure,.topic-section-disclosure,#topics-tree-toggle-slot{display:none!important}
</style></noscript>`,
  quizzes: `<noscript data-prerender-nojs><style>
.quiz-hub-browse.is-overview .quiz-hub-catalog{display:block}
.quiz-hub-browse.is-overview .quiz-hub-browse__head{display:flex}
.quiz-hub-show-all{display:none}
</style></noscript>`,
};

function ensureNoJsStyle(html, kind) {
  if (html.includes('data-prerender-nojs')) return html;
  return html.replace('</head>', `    ${NOJS_STYLE[kind]}
</head>`);
}

function ensureJsFlag(html) {
  if (html.includes('data-prerender-js')) return html;
  return html.replace(/<head>\s*\n/, (m) => `${m}    <script data-prerender-js>document.documentElement.classList.add('js')</script>\n`);
}

function walkTopics(items, fn, depth = 0, parents = []) {
  for (const t of items || []) {
    fn(t, depth, parents);
    if (t.subtopics?.length) walkTopics(t.subtopics, fn, depth + 1, parents.concat(t));
  }
}

function seriesIndex(id) {
  return readJson(`data/${id}-topics-index.json`);
}

function countStats(topics) {
  let live = 0, total = 0;
  walkTopics(topics, (t) => { total += 1; if (!t.is_placeholder) live += 1; });
  return { live, total };
}

/* ---------------------------------------------------------------- Codex */

function renderTopicIndexList(sourceId, items) {
  if (!items?.length) return '';
  const lis = items.map((t) => {
    const soon = !!t.is_placeholder;
    const dive = `dive/${sourceId}/${t.id}.html`;
    const hasPage = fs.existsSync(path.join(ROOT, dive));
    const label = esc(t.title) + (soon ? ' <span class="codex-topic-index__soon">(coming soon)</span>' : '');
    // Coming-soon topics that have a stub page link to it (the page offers next steps); titles-only nodes stay plain.
    const name = hasPage ? `<a href="${dive}">${label}</a>` : `<span>${label}</span>`;
    const kids = t.subtopics?.length ? renderTopicIndexList(sourceId, t.subtopics) : '';
    return `<li>${name}${kids}</li>`;
  }).join('\n');
  return `<ul>\n${lis}\n</ul>`;
}

function prerenderCodex() {
  const rel = 'codex.html';
  const before = read(rel);
  let html = ensureNoJsStyle(ensureJsFlag(before), 'codex');

  // Archive stats (same numbers codex.js paints from data/archive-stats.json).
  const stats = readJson('data/archive-stats.json');
  stats.soon = Math.max(0, stats.total - stats.live);
  let statsNote = '';
  try {
    const mm = readJson('data/mind-map-stats.json');
    const mapSoon = Math.max(0, (mm.total || 0) - (mm.live || 0));
    if (mapSoon > 0 && stats.soon > mapSoon) {
      statsNote = `\n      <p class="codex-stats-note">${stats.soon} on the way across the archive, including ${mapSoon} on the Master Mind Map.</p>`;
    }
  } catch (e) { statsNote = ''; }
  const statsHtml = `
    <div class="codex-stats-bar codex-hub-panel">
      <div class="codex-stats-grid">
        <div class="codex-stat">
          <div class="codex-stat-value">${stats.sources}</div>
          <div class="codex-stat-label">Series</div>
        </div>
        <div class="codex-stat">
          <div class="codex-stat-value">${stats.live}</div>
          <div class="codex-stat-label">Ready now</div>
        </div>
        <div class="codex-stat">
          <div class="codex-stat-value">${stats.soon}</div>
          <div class="codex-stat-label">On the way</div>
        </div>
      </div>${statsNote}
    </div>
  `;
  html = html.replace(/(<div id="codex-archive-stats"[^>]*>)([\s\S]*?)(\n        <\/div>\n        <div id="codex-toolbar")/, (m, open, inner, tail) => {
    const o = open.replace('aria-busy="true"', 'aria-busy="false"');
    const s = '<!-- prerender:codex-stats:start -->', e = '<!-- prerender:codex-stats:end -->';
    return `${o}${s}${statsHtml}${e}${tail}`;
  });

  // Recently added (same three cards the inline script paints from data/latest.json).
  const latest = readJson('data/latest.json');
  const recent = (latest.shelf || latest.recent || []).slice(0, 3)
    .map((c) => `<a href="${esc(c.path)}"><strong>${esc(c.title)}</strong><small>${esc(c.series)}</small></a>`).join('');
  html = html.replace(/(<div id="codex-recent" class="codex-recent">)([\s\S]*?)(<\/div>)/, (m, open, inner, close) =>
    `${open}<!-- prerender:codex-recent:start -->${recent}<!-- prerender:codex-recent:end -->${close}`);

  // Full topic index, grouped by series in the Codex display order.
  const sources = readJson('data/sources.json').sources;
  const order = [...sources].sort((a, b) => CODEX_RANK.indexOf(a.id) - CODEX_RANK.indexOf(b.id));
  const sections = order.map((src) => {
    const idx = seriesIndex(src.id);
    const st = countStats(idx.topics);
    const soon = st.total - st.live;
    const meta = st.live === 0 ? `${st.total} topics · coming soon` : soon ? `${st.live} of ${st.total} ready` : `${st.live} topics`;
    return `<section class="codex-topic-index__series">
<h3><a href="series-${esc(src.id)}.html">${esc(idx.title || src.title)}</a> <span class="codex-topic-index__meta">${esc(meta)}</span></h3>
${renderTopicIndexList(src.id, idx.topics)}
</section>`;
  }).join('\n');
  const indexHtml = `
<nav class="codex-topic-index" aria-label="All topics">
<h2 class="codex-subhead text-xl font-semibold mt-12 mb-2">All topics by series</h2>
<p class="codex-topic-index__lead">Every topic in the archive, series by series. Search and filters need JavaScript; this list works without it.</p>
${sections}
</nav>
`;
  html = putBlock(html, 'codex-index', indexHtml, '            <h2 class="codex-subhead text-xl font-semibold mt-12 mb-2">Recently added</h2>');

  html = html.replace(
    '<strong>JavaScript is required</strong> to search the Codex and browse transmissions. Please enable JavaScript, or return to the <a href="index.html">homepage</a>.',
    'Search and filters need JavaScript. Every series and topic is listed below, and you can also return to the <a href="index.html">homepage</a>.'
  );
  save(rel, before, html);
}

/* ---------------------------------------------------------- Series hubs */

function replaceElementInner(html, id, content) {
  const open = new RegExp(`<div id="${id}"[^>]*>`).exec(html);
  if (!open) throw new Error(`#${id} not found`);
  const start = open.index + open[0].length;
  // find matching close div
  const re = /<(\/?)div\b[^>]*>/g;
  re.lastIndex = start;
  let depth = 1, t, end = -1;
  while ((t = re.exec(html))) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) { end = t.index; break; }
  }
  if (end === -1) throw new Error(`#${id} close not found`);
  const tag = open[0].replace(/ aria-busy="true"/, ' aria-busy="false"');
  return { html: html.slice(0, open.index) + tag + content + html.slice(end), };
}

async function prerenderSeries() {
  for (const id of SERIES) {
    const rel = `series-${id}.html`;
    const before = read(rel);
    let html = ensureNoJsStyle(ensureJsFlag(before), 'series');
    const desk = await renderSeriesPage(id, { mobile: false });
    const mob = await renderSeriesPage(id, { mobile: true });
    const header = desk.header.replace(/(<img src="[^"]*"[^>]*class="source-hero-img"[^>]*loading="eager")/, '$1 fetchpriority="high"');
    html = replaceElementInner(html, 'source-header', header).html;
    let container;
    if (mob.container !== desk.container) {
      container = `\n<!-- prerender:tree-desktop:start --><div data-tree-variant="desktop">${desk.container}</div><!-- prerender:tree-desktop:end -->` +
        `<!-- prerender:tree-mobile:start --><template data-tree-variant="mobile">${mob.container}</template><!-- prerender:tree-mobile:end -->` +
        MOBILE_SWAP_SCRIPT;
    } else {
      container = desk.container;
    }
    html = replaceElementInner(html, 'topics-container', container).html;
    html = html.replace(
      '<strong>JavaScript is required</strong> to browse topics in this series. Please enable JavaScript, or explore the <a href="codex.html">Codex</a>.',
      'Search and filters need JavaScript. Every topic in this series is listed below, or explore the <a href="codex.html">Codex</a>.'
    );
    save(rel, before, html);
  }
}

/* ---------------------------------------------------------- Quizzes hub */

function quizThumb(rel) {
  if (!rel) return '';
  const m = /^images\/([\w-]+)\/(.+)\.webp$/i.exec(rel);
  // Real width descriptors, and only when every display copy exists on disk.
  const srcset = m ? topicSrcset(rel) : '';
  return `<span class="quiz-hub-card__thumb"><img src="${esc(rel)}"${srcset ? ` srcset="${esc(srcset)}" sizes="88px"` : ''} alt="" width="160" height="160" loading="lazy" decoding="async" onerror="this.parentElement.classList.add('quiz-hub-card__thumb--fallback');this.remove();"></span>`;
}

function quizRow(quiz) {
  const key = quiz.key || `${quiz.sourceId}/${quiz.id}`;
  const searchBlob = [quiz.title, quiz.subtitle, quiz.sourceId, quiz.sourceLabel, quiz.sourceTitle, quiz.sourceShort].join(' ').toLowerCase();
  const focusId = `quiz-${esc(String(key).replace(/[^\w-]+/g, '-'))}`;
  const series = quiz.sourceLabel || quiz.sourceShort || '';
  return `<a href="${esc(quiz.href)}" class="quiz-hub-row quiz-hub-card" role="listitem" id="${focusId}" data-source="${esc(quiz.sourceId)}" data-quiz-key="${esc(key)}" data-search="${esc(searchBlob)}"${quiz.topicImage ? ' data-has-thumb' : ''}>
  ${quizThumb(quiz.topicImage)}
  <span class="quiz-hub-row__status" data-quiz-status-label hidden>Not started</span>
  <span class="quiz-hub-row__body">
    ${series ? `<span class="quiz-hub-card__series">${esc(series)}</span>` : ''}
    <span class="quiz-hub-card__title quiz-hub-row__title">${esc(quiz.title)}</span>
    <span class="quiz-hub-card__meta quiz-hub-row__meta">
      <span class="quiz-hub-card__count quiz-hub-row__count">${quiz.questionCount || 0} Q</span>
      <span class="quiz-hub-card__score quiz-hub-row__score" data-quiz-score hidden></span>
      <span class="quiz-hub-row__attempts" data-quiz-attempts hidden></span>
    </span>
  </span>
  <span class="quiz-hub-card__cta quiz-hub-row__cta">Start →</span>
</a>`;
}

function prerenderQuizzesHub() {
  const rel = 'quizzes.html';
  const before = read(rel);
  let html = ensureNoJsStyle(ensureJsFlag(before), 'quizzes');
  const index = readJson('data/quizzes-index.json');
  const sources = index.sources || [];
  const bySource = {};
  (index.quizzes || []).forEach((q) => { const sid = q.sourceId || 'other'; (bySource[sid] ||= []).push(q); });
  const order = sources.map((s) => s.id).filter(Boolean);
  Object.keys(bySource).forEach((id) => { if (!order.includes(id)) order.push(id); });
  const grid = order.map((sourceId) => {
    const list = bySource[sourceId] || [];
    if (!list.length) return '';
    const meta = sources.find((s) => s.id === sourceId) || { id: sourceId, label: sourceId, title: sourceId, short: '' };
    list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    const rows = list.map(quizRow).join('\n');
    return `<section class="quiz-hub-section" data-source-section="${esc(sourceId)}" id="quiz-source-${esc(sourceId)}">
  <header class="quiz-hub-section__head">
    <div>
      <p class="quiz-hub-section__eyebrow">${esc(meta.short || meta.label || '')}</p>
      <h2 class="quiz-hub-section__title">${esc(meta.title || meta.label || sourceId)}</h2>
      <p class="quiz-hub-section__meta"><span class="quiz-hub-section__count" data-section-count>${list.length}</span> ${list.length === 1 ? 'quiz' : 'quizzes'} in this series</p>
    </div>
    <span class="quiz-hub-section__chev" aria-hidden="true">▾</span>
    <a href="series-${esc(sourceId)}.html" class="quiz-hub-section__link">Browse topics →</a>
  </header>
  <div class="quiz-hub-section__grid" role="list">
${rows}
  </div>
</section>`;
  }).filter(Boolean).join('\n');
  const S = '<!-- QUIZZES-GRID-START -->', E = '<!-- QUIZZES-GRID-END -->';
  const i = html.indexOf(S), j = html.indexOf(E);
  if (i === -1 || j === -1) throw new Error('quizzes.html: grid markers not found');
  html = html.slice(0, i + S.length) + '\n<!-- prerender:quiz-catalog:start -->\n' + grid + '\n<!-- prerender:quiz-catalog:end -->\n' + html.slice(j);
  save(rel, before, html);
}

/* ----------------------------------------------------------- Quiz pages */

function prerenderQuizPages() {
  let count = 0;
  for (const source of fs.readdirSync(path.join(ROOT, 'quiz'))) {
    const dir = path.join(ROOT, 'quiz', source);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
      const rel = `quiz/${source}/${name}`;
      const before = read(rel);
      const m = /<script type="application\/json" id="quiz-data">([\s\S]*?)<\/script>/.exec(before);
      if (!m) { console.warn(`No inline quiz data: ${rel}`); continue; }
      const d = JSON.parse(m[1]);
      let html = ensureJsFlag(before);
      const topicId = d.topicId || d.id || name.replace(/\.html$/, '');
      const title = d.title || d.topicTitle || topicId;
      const baseQuizTitle = /quiz$/i.test(title) ? title : `${title} Quiz`;
      // sync-quiz-chrome adds the series ("… Quiz · Alice") when two series share a topic title.
      const pageTitle = /<title>([^<]*?) \| 21st Memory<\/title>/.exec(before);
      const pageQuizTitle = pageTitle ? pageTitle[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'") : '';
      const quizTitle = pageQuizTitle.startsWith(`${baseQuizTitle} · `) ? pageQuizTitle : baseQuizTitle;
      const n = d.questions.length;
      const dive = `../../dive/${source}/${topicId}.html`;
      const hasDive = fs.existsSync(path.join(ROOT, 'dive', source, `${topicId}.html`));
      const qs = d.questions.map((q, qi) => {
        const opts = (q.options || []).map((o) => {
          const correct = !!o.isCorrect;
          return `<li class="quiz-static__option${correct ? ' quiz-static__option--correct' : ''}"><span class="quiz-static__label">${esc(o.label)}.</span> ${esc(o.text)}${correct ? ' <strong class="quiz-static__correct">(correct answer)</strong>' : ''}${o.rationale ? `<span class="quiz-static__why">${esc(o.rationale)}</span>` : ''}</li>`;
        }).join('\n');
        const sec = q.reportSection && q.reportSection.id && hasDive
          ? `<p class="quiz-static__section">From the report: <a href="${dive}#${esc(q.reportSection.id)}">${esc(decodeEntities(q.reportSection.title || 'Read this section'))}</a></p>` : '';
        return `<li class="quiz-static__q">
<details>
<summary><span class="quiz-static__num">Question ${qi + 1}.</span> ${esc(q.question)}</summary>
<ol class="quiz-static__options" type="A">
${opts}
</ol>
${sec}
</details>
</li>`;
      }).join('\n');
      const reflection = d.reflection && d.reflection.body
        ? `<h2 class="quiz-static__h2">${esc(d.reflection.title || 'Reflection')}</h2>\n<p>${esc(d.reflection.body)}</p>` : '';
      const block = `
    <section class="quiz-static" data-quiz-static aria-labelledby="quiz-static-title">
      <p class="quiz-kicker">Living Truth Quiz · ${n} questions</p>
      <h1 id="quiz-static-title" class="quiz-title">${esc(quizTitle)}</h1>
      ${d.subtitle ? `<p class="quiz-intro">${esc(d.subtitle)}</p>` : ''}
      <p class="quiz-static__links">${hasDive ? `<a href="${dive}" class="text-link">Read the ${esc(d.topicTitle || title)} report</a> · ` : ''}<a href="../../quizzes.html" class="text-link">Browse every quiz</a> · <a href="../../codex.html" class="text-link">Codex</a></p>
      <p class="quiz-static__note">Taking the quiz interactively, with instant feedback or scoring at the end, needs JavaScript. Every question is listed here with its options, the correct answer and the explanation from the report. Open a question to see them.</p>
      <h2 class="quiz-static__h2">Questions and answers</h2>
      <ol class="quiz-static__list">
${qs}
      </ol>
      ${reflection}
    </section>`;
      // Drop the old noscript notice: the static section carries the same intro.
      html = html.replace(/[ \t]*<noscript>\s*<section class="noscript-notice quiz-noscript"[\s\S]*?<\/noscript>\r?\n?/, '');
      html = ensureQuizStaticMarkers(html);
      if (!html) throw new Error(`#quiz-root not found in ${rel}`);
      html = putBlock(html, 'quiz-static', block + '\n    ', null);
      if (!html.includes('<!-- prerender:quiz-static:start -->')) throw new Error('unreachable');
      save(rel, before, html);
      count += 1;
    }
  }
  return count;
}

async function main() {
  prerenderCodex();
  await prerenderSeries();
  prerenderQuizzesHub();
  const q = prerenderQuizPages();
  if (CHECK) {
    if (stale.length) { console.error(`prerender-static: ${stale.length} stale page(s):\n  ${stale.join('\n  ')}`); process.exit(1); }
    console.log('prerender-static: all pages up to date');
    return;
  }
  console.log(`prerender-static: codex.html, ${SERIES.length} series hubs, quizzes.html, ${q} quiz pages checked; ${written} file(s) updated`);
}

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { endOfQuizRoot, ensureQuizStaticMarkers, removeQuizStaticBlock };
