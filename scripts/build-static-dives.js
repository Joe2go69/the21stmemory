/**
 * Prerender static deep-dive pages for SEO:
 *   dive/{source}/{topicId}.html
 *
 * Live topics get full content + indexable meta.
 * Stub/TODO topics get a noindex "coming soon" shell.
 *
 * Run: node scripts/build-static-dives.js
 */
const fs = require('fs');
const path = require('path');
const markedLib = require('../assets/js/vendor/marked.min.js');
const markedParse = markedLib.parse || markedLib.marked;
const { renderNavbar, renderFooter } = require('./chrome-renderer');
const { lastChanged, today } = require('./lib/git-dates');
const { compareAddedDesc } = require('./lib/topic-added');
const { topicSrcset, infographicDisplay } = require('./lib/image-variants');

const ROOT = path.join(__dirname, '..');

// Portrait and square hero art (ratio under 1.2) gets the split / whole-art hero
// instead of the 21:9 banner crop (Phase 3 item 3.14).
function webpSize(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (chunk === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
  } catch (_) {
    /* missing file: fall back to the banner */
  }
  return null;
}
function heroArtSize(rel) {
  const clean = String(rel || '').split('?')[0].replace(/^\.?\//, '');
  if (!clean || /^https?:/i.test(clean)) return null;
  return webpSize(path.join(ROOT, clean));
}

const BASE_URL = 'https://21stmemory.com';
const ASSET_BASE = '../../';
const OUT_ROOT = path.join(ROOT, 'dive');

const navbarData = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'assets/data/navbar.json'), 'utf8')
);
const footerData = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'assets/data/footer.json'), 'utf8')
);
const seoBrand = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'assets/data/seo.json'), 'utf8')
).brand;

const navbarHTML = renderNavbar(navbarData, { basePath: ASSET_BASE });
const footerHTML = renderFooter(footerData, { basePath: ASSET_BASE });

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Turn the entities marked already wrote back into characters, so escapeHtml() escapes them once, not twice. */
function decodeHtmlEntities(value) {
  return String(value ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, '&#39;');
}

function encodeAssetPath(assetPath) {
  if (!assetPath) return '';
  return String(assetPath)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function withAsset(relPath) {
  if (!relPath) return '';
  if (/^https?:\/\//i.test(relPath)) return relPath;
  return ASSET_BASE + encodeAssetPath(relPath.replace(/^\//, ''));
}

function walkTopics(topics, acc = [], path = []) {
  for (const item of topics || []) {
    const current = [...path, item];
    acc.push({ item, path: current });
    if (item.subtopics?.length) walkTopics(item.subtopics, acc, current);
  }
  return acc;
}

function isStub(indexItem, content) {
  if (indexItem.is_placeholder) return true;
  const report = (content.report || '').trim();
  if (!report) return true;
  if (report.includes('TODO')) return true;
  if ((indexItem.topic_image || content.topic_image || '').includes('PLACEHOLDER')) return true;
  return false;
}

function estimateReadingTime(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 200))} min read`;
}

function formatHeroDate(isoDate) {
  const raw = String(isoDate || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[Number(match[2]) - 1];
  if (!month) return raw;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function renderHeroMeta({ sourceTitle, readingTime, lastUpdated }) {
  const parts = [];
  if (sourceTitle) {
    parts.push(`<span class="deep-dive-hero-meta__path">${escapeHtml(sourceTitle)}</span>`);
  }
  if (readingTime) {
    parts.push(`<span class="deep-dive-hero-meta__item">${escapeHtml(readingTime)}</span>`);
  }
  if (lastUpdated) {
    parts.push(
      `<time class="deep-dive-hero-meta__item" datetime="${escapeAttr(lastUpdated)}">Updated ${escapeHtml(formatHeroDate(lastUpdated))}</time>`
    );
  }
  if (!parts.length) return '';
  return `<div class="deep-dive-hero-meta">${parts.join(
    '<span class="deep-dive-hero-meta__dot" aria-hidden="true">·</span>'
  )}</div>`;
}

function renderHeroDeck(description) {
  const first = String(description || '')
    .split(/\n\n+/)
    .map((p) => p.trim())
    .find(Boolean);
  if (!first) return '';
  return `<p class="deep-dive-hero-deck">${escapeHtml(first)}</p>`;
}

function sanitizeReportHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

function classifyTermVoice(headingText) {
  const t = String(headingText || '')
    .replace(/<[^>]+>/g, '')
    .toLowerCase();
  if (/guid(e|ance)|remembrance|integration|practice/.test(t)) return 'guidance';
  if (/nuance|caveat|further exploration/.test(t)) return 'caveat';
  if (/reminder|takeaway|revelation|insight|dot connection/.test(t)) return 'takeaway';
  if (/terminolog|glossary|definition/.test(t)) return 'glossary';
  return 'glossary';
}

function collectReportFigures(text) {
  const found = [];
  const add = (value, label) => {
    if (found.some((item) => item.value === value)) return;
    found.push({ value, label });
  };
  const src = String(text || '');
  if (/178,000/.test(src)) add('178,000', 'year cycle');
  if (/\b97\s*%/.test(src)) add('97%', 'NPC overlay');
  if (/520\s*million/i.test(src)) add('520 million', 'souls remaining');
  if (/4,000/.test(src) && /ancient/i.test(src)) add('4,000', 'Ancients');
  if (/30[-\s]?second/i.test(src)) add('30 seconds', 'EMF flash');
  return found.slice(0, 4);
}

function renderReportFigures(figures) {
  if (!figures || figures.length < 2) return '';
  return `<aside class="report-figures" aria-label="Key figures">${figures
    .map(
      (fig) =>
        `<div class="report-figure"><span class="report-figure__value">${escapeHtml(
          fig.value
        )}</span><span class="report-figure__label">${escapeHtml(fig.label)}</span></div>`
    )
    .join('')}</aside>`;
}

function stripDuplicateReportTitle(html) {
  return String(html || '').replace(/^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i, '');
}

function markReportLead(html) {
  let done = false;
  return String(html || '').replace(/<p(\s[^>]*)?>/i, (match, attrs = '') => {
    if (done) return match;
    done = true;
    if (/\bclass\s*=/.test(attrs)) {
      return `<p${attrs.replace(/class=(["'])([^"']*)\1/, 'class=$1$2 report-lead$1')}>`;
    }
    return `<p class="report-lead"${attrs}>`;
  });
}

function insertReportFigures(html, figures) {
  const block = renderReportFigures(figures);
  if (!block) return html;
  if (/\breport-figures\b/.test(html)) return html;
  const leadClose = html.search(/class="[^"]*\breport-lead\b[^"]*"/i);
  if (leadClose < 0) return html;
  const endP = html.indexOf('</p>', leadClose);
  if (endP < 0) return html;
  return `${html.slice(0, endP + 4)}\n${block}${html.slice(endP + 4)}`;
}

function enhanceReportQuotes(html) {
  const blocks = [...String(html || '').matchAll(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi)];
  if (!blocks.length) return html;

  let pick = blocks[0];
  const passageIdx = html.search(/<h2\b[^>]*>[\s\S]*?(notable|passage|direct insight)[\s\S]*?<\/h2>/i);
  const inPassages = passageIdx >= 0
    ? blocks.filter((m) => m.index > passageIdx)
    : blocks;
  const pool = inPassages.length ? inPassages : blocks;
  pick = pool.reduce((best, cur) => {
    const a = (best[0].replace(/<[^>]+>/g, '') || '').length;
    const b = (cur[0].replace(/<[^>]+>/g, '') || '').length;
    return b > a ? cur : best;
  }, pool[0]);

  if ((pick[0].replace(/<[^>]+>/g, '') || '').trim().length < 80) return html;

  return html.replace(pick[0], (orig) => {
    if (/\breport-pullquote\b/.test(orig)) return orig;
    const inner = orig.replace(/^<blockquote\b[^>]*>/i, '').replace(/<\/blockquote>\s*$/i, '');
    return `<blockquote class="report-pullquote">${inner}<footer class="report-pullquote__source">Thalon Thor · transmission</footer></blockquote>`;
  });
}

function enhanceReportCoda(html, assetBase = ASSET_BASE) {
  const mark = escapeAttr(`${assetBase}images/21st-mark.webp`);
  return String(html || '').replace(
    /<h2\b[^>]*>\s*Closing Invitation\s*<\/h2>\s*(<p\b[^>]*>[\s\S]*?<\/p>)/i,
    (_, paragraph) => {
      const text = paragraph.replace(/^<p\b[^>]*>/i, '').replace(/<\/p>\s*$/i, '');
      return `<footer class="report-coda"><div class="report-coda__rule" aria-hidden="true"></div><p class="report-coda__text">${text}</p><img class="report-coda__mark" src="${mark}" alt="" width="40" height="40" decoding="async" /></footer>`;
    }
  );
}

function enhanceReportHtml(html, sourceText) {
  let out = stripDuplicateReportTitle(sanitizeReportHtml(html));
  out = enhanceTerminologyHtml(out);
  out = markReportLead(out);
  out = insertReportFigures(out, collectReportFigures(sourceText || out.replace(/<[^>]+>/g, ' ')));
  out = enhanceReportQuotes(out);
  out = enhanceReportCoda(out);
  out = addReportAnchors(out);
  return out;
}

function anchorSlug(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '') || 'section';
}

/**
 * Stable ids on report headings ("r-…") and term cards ("term-…") so quiz
 * "Why" explanations can link to the exact section. The client TOC keeps
 * existing ids, so these also become the TOC anchors.
 */
function addReportAnchors(html) {
  if (!html) return html;
  const used = new Set();
  const unique = (base) => {
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    return id;
  };
  let out = html.replace(
    /<article class="(term-card\b[^"]*)"([^>]*)>(\s*<h3 class="term-card__term">([\s\S]*?)<\/h3>)/g,
    (m, cls, attrs, inner, term) =>
      /\bid=/.test(attrs) ? m : `<article class="${cls}"${attrs} id="${unique(`term-${anchorSlug(term)}`)}">${inner}`
  );
  out = out.replace(/<h([23])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (m, level, attrs, inner) => {
    if (/\bid=/.test(attrs) || /term-card__term/.test(attrs)) return m;
    return `<h${level}${attrs} id="${unique(`r-${anchorSlug(inner)}`)}">${inner}</h${level}>`;
  });
  return out;
}

function renderMarkdown(md) {
  if (!md) return '';
  const html = markedParse(md);
  return enhanceReportHtml(html, md);
}

function renderFolioMasthead({ sourceTitle, readingTime, assetBase = ASSET_BASE }) {
  const parts = ['<span class="report-folio-kicker">Decoded report</span>'];
  if (sourceTitle) {
    parts.push(`<span class="report-folio-path">${escapeHtml(sourceTitle)}</span>`);
  }
  if (readingTime) {
    parts.push(`<span class="report-folio-time">${escapeHtml(readingTime)}</span>`);
  }
  return `<header class="report-folio-masthead">
    <img src="${escapeAttr(assetBase + 'images/21st-mark.webp')}" alt="" class="report-folio-mark" width="36" height="36" decoding="async" />
    <div class="report-folio-meta">${parts.join(
      '<span class="report-folio-dot" aria-hidden="true">·</span>'
    )}</div>
    <a href="${escapeAttr(assetBase + 'source.html')}" class="text-link report-folio-source">Original transmissions →</a>
  </header>`;
}

/**
 * Strip list-item leftovers after the term <strong>.
 * Never put HTML entities inside a [] class — "&middot;" matches the
 * letters m/i/d/o/t (and D/T/O with the i flag), which ate "Death" → "eath".
 */
function cleanTermDefinition(defHtml) {
  let html = String(defHtml || '');
  const leadSpace = /^(?:\s|&nbsp;|&#160;)+/i;
  const leadWrap = /^(?:<\/p>|<p\b[^>]*>)+/i;
  const trailWrap = /(?:<\/p>|<p\b[^>]*>)+\s*$/i;
  const separators = /^(?:[-–—:·•]|&middot;)+/i;

  html = html.replace(leadSpace, '');
  html = html.replace(leadWrap, '');
  html = html.replace(leadSpace, '');
  html = html.replace(separators, '');
  html = html.replace(leadSpace, '');
  html = html.replace(leadWrap, '');
  html = html.replace(trailWrap, '');
  return html.trim();
}

/**
 * Transform definition-style lists after h2/h3 into term cards.
 * Covers Key Terminology, Key Reminders, Guidance lists, etc.
 * Leaves original markup if parsing fails or list is not term-like.
 */
function enhanceTerminologyHtml(html) {
  if (!html) return html;

  return html.replace(
    /(<h[23][^>]*>[\s\S]*?<\/h[23]>)\s*<ul>([\s\S]*?)<\/ul>/gi,
    (match, heading, ulInner) => {
      const liMatches = [...ulInner.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
      if (liMatches.length < 2) return match;

      const cards = [];
      for (const liMatch of liMatches) {
        const liHtml = liMatch[1];
        const strongMatch = liHtml.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
        if (!strongMatch) continue;
        // marked already escaped the text (Plato&#39;s), so decode before escaping it again
        const term = decodeHtmlEntities(strongMatch[1].replace(/<[^>]+>/g, ''))
          .trim()
          .replace(/[:：]\s*$/, '');
        if (!term) continue;
        let defHtml = cleanTermDefinition(
          liHtml.slice(liHtml.indexOf(strongMatch[0]) + strongMatch[0].length)
        );
        if (!defHtml) continue;
        cards.push(
          `<article class="term-card" role="listitem"><h3 class="term-card__term">${escapeHtml(term)}</h3><div class="term-card__def">${defHtml}</div></article>`
        );
      }

      // Require majority of items to be term/definition rows
      if (cards.length < 2 || cards.length < liMatches.length * 0.5) return match;
      const voice = classifyTermVoice(heading);
      const voiced = cards.map((card) =>
        card.replace('class="term-card"', `class="term-card term-card--${voice}"`)
      );
      return `${heading}\n<div class="term-card-grid term-card-grid--${voice}" data-term-voice="${voice}" role="list">\n${voiced.join('\n')}\n</div>`;
    }
  );
}

function renderStudyToolbar() {
  return `<div id="report-study-toolbar" class="report-study-toolbar" role="toolbar" aria-label="Reading comfort">
    <div class="report-study-group" role="group" aria-label="Text size">
      <span class="report-study-label" id="report-size-label">Text</span>
      <button type="button" class="report-study-btn report-study-btn--size" data-report-size="sm" aria-pressed="false" aria-labelledby="report-size-label" title="Smaller text">A</button>
      <button type="button" class="report-study-btn report-study-btn--size report-study-btn--size-md" data-report-size="md" aria-pressed="true" aria-labelledby="report-size-label" title="Default text">A</button>
      <button type="button" class="report-study-btn report-study-btn--size report-study-btn--size-lg" data-report-size="lg" aria-pressed="false" aria-labelledby="report-size-label" title="Larger text">A</button>
    </div>
    <button type="button" class="report-study-btn" data-report-print aria-label="Print or save report as PDF">Print</button>
  </div>`;
}

function renderShareMenu({ canonical, title }) {
  return `<div class="share-menu share-menu--inline" data-share-url="${escapeAttr(canonical)}" data-share-title="${escapeAttr(title)}">
    <button type="button" class="dive-hero-link share-menu__toggle" aria-expanded="false" aria-haspopup="true" aria-label="Share this topic">Share</button>
    <div class="share-menu__panel" role="menu" hidden>
      <button type="button" class="share-menu__item" role="menuitem" data-share-action="copy-link">Copy link</button>
      <button type="button" class="share-menu__item" role="menuitem" data-share-action="copy-report">Copy report link</button>
      <button type="button" class="share-menu__item" role="menuitem" data-share-action="copy-title">Copy title + URL</button>
      <button type="button" class="share-menu__item" role="menuitem" data-share-action="native-share">Share…</button>
    </div>
  </div>`;
}

function renderPlateCaption(kind, action) {
  const isPlate = kind === 'plate';
  return `<div class="dive-plate-caption ${isPlate ? 'infographic-artifact-caption' : 'slide-deck-artifact-caption'}">
                    <span>${isPlate ? 'Infographic' : 'Slide deck'}</span>
                    <span class="${isPlate ? 'infographic-artifact-zoom' : 'slide-deck-artifact-action'} dive-plate-action">${escapeHtml(action)}</span>
                  </div>`;
}

// In-page plate frame width (CSS px), so phones pick the 1024px display copy
// and big/retina screens can still take the original.
const PLATE_SIZES = '(max-width: 767px) calc(100vw - 4rem), 34rem';

function renderPlateCard({ kind, src, rel, alt, href, action, solo }) {
  const isPlate = kind === 'plate';
  const artifactClass = isPlate ? 'infographic-artifact' : 'slide-deck-artifact';
  // The lightbox/zoom always opens the full original (data-infographic-src).
  const dataAttr = isPlate
    ? `data-infographic-src="${escapeAttr(src)}"`
    : `data-pdf-url="${escapeAttr(href)}"`;
  const colClass = solo ? 'md:col-span-12 max-w-3xl mx-auto' : 'md:col-span-6';
  const display = isPlate && rel ? infographicDisplay(rel) : null;
  const imgAttrs = display
    ? `src="${escapeAttr(withAsset(display.src))}" srcset="${escapeAttr(
        display.srcset
          .split(', ')
          .map((part) => {
            const [file, w] = part.split(' ');
            return `${withAsset(file)} ${w}`;
          })
          .join(', ')
      )}" sizes="${PLATE_SIZES}" width="${display.width}" height="${display.height}"`
    : `src="${escapeAttr(src)}" width="800" height="600"`;
  const media = src
    ? `<img ${imgAttrs} alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`
    : `<div class="dive-plate__void" aria-hidden="true"></div>`;
  return `<div class="${colClass}">
          <div class="dive-media-card media-panel static-card surface-static p-4 sm:p-5 h-full flex flex-col">
            <div class="dive-media-card__frame media-frame surface-media w-full max-w-none flex-1">
              <div class="media-scrim overflow-hidden dive-media-card__scrim flex items-center justify-center">
                <div class="${artifactClass} dive-plate${src ? '' : ' dive-plate--empty'}" role="button" tabindex="0" ${dataAttr}>
                  ${media}
                  ${renderPlateCaption(kind, action)}
                </div>
              </div>
            </div>
          </div>
        </div>`;
}

function renderSectionHeading(label, id) {
  const idAttr = id ? ` id="${escapeAttr(id)}"` : '';
  return `<div${idAttr} class="dive-section-head full-bleed-divider">
      <div class="dive-section-head__line" aria-hidden="true"></div>
      <h2 class="dive-section-head__label">${escapeHtml(label)}</h2>
      <div class="dive-section-head__line" aria-hidden="true"></div>
    </div>`;
}

function divePath(sourceId, topicId) {
  return `dive/${sourceId}/${topicId}.html`;
}

function diveUrl(sourceId, topicId) {
  return `${BASE_URL}/${divePath(sourceId, topicId)}`;
}

// Short content hash so social sites re-fetch a card only when it really changes.
function shareCardVersion(rel) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  return require('crypto').createHash('sha1').update(buf).digest('hex').slice(0, 8);
}

function absoluteImage(rel) {
  if (!rel) return seoBrand.defaultImage || `${BASE_URL}/images/og-default.webp`;
  if (/^https?:\/\//i.test(rel)) return rel;
  return `${BASE_URL}/${rel.replace(/^\//, '')}`;
}

function findAdjacent(flat, topicId) {
  const idx = flat.findIndex((e) => e.item.id === topicId);
  if (idx < 0) return { prev: null, next: null };
  let prev = null;
  let next = null;
  for (let i = idx - 1; i >= 0; i--) {
    if (!flat[i].isStub) {
      prev = flat[i];
      break;
    }
  }
  for (let i = idx + 1; i < flat.length; i++) {
    if (!flat[i].isStub) {
      next = flat[i];
      break;
    }
  }
  return { prev, next };
}

const SERIES_SHORT = {
  alice: 'Alice',
  breakdown: 'Mega Breakdown',
  ascension: 'Ascension',
  revelations: 'Revelations',
  'special-requests': 'Special Requests',
};

function renderBreadcrumbs({ sourceId, sourceTitle, topicPath, currentTitle }) {
  const crumbs = [
    { label: 'Codex', href: `${ASSET_BASE}codex.html` },
    { label: sourceTitle, href: `${ASSET_BASE}series-${encodeURIComponent(sourceId)}.html` },
  ];
  if (topicPath?.length) {
    topicPath.slice(0, -1).forEach((item) => {
      crumbs.push({
        label: item.title,
        href: `${ASSET_BASE}dive/${sourceId}/${item.id}.html`,
      });
    });
  }
  const items = crumbs
    .map(
      (crumb, i) => `
      <li class="breadcrumb-item flex items-center gap-1">
        ${i > 0 ? '<span class="breadcrumb-sep text-mem-dim" aria-hidden="true">›</span>' : ''}
        <a href="${escapeAttr(crumb.href)}" class="breadcrumb-link hover:text-white transition">${escapeHtml(crumb.label)}</a>
      </li>`
    )
    .join('');
  // Phones (<720px): one "‹ Parent" back link instead of a 3-row crumb trail (CSS swaps them).
  const parent = crumbs[crumbs.length - 1];
  const backLink = `<a href="${escapeAttr(parent.href)}" class="breadcrumb-link breadcrumb-back" aria-label="Back to ${escapeAttr(parent.label)}"><span aria-hidden="true">‹</span> ${escapeHtml(parent.label)}</a>`;
  const seriesHref = `${ASSET_BASE}series-${encodeURIComponent(sourceId)}.html`;
  const shortSeries = SERIES_SHORT[sourceId] || sourceTitle;
  // Phones keep the way back up: Codex › series › (parent topic) › this topic.
  const phoneParent = parent && parent.href && parent.href.includes('/dive/')
    ? `<a href="${escapeAttr(parent.href)}" class="breadcrumb-link">${escapeHtml(parent.label)}</a><span class="breadcrumb-sep text-mem-dim" aria-hidden="true">›</span>`
    : '';
  const phone = `<p class="breadcrumb-phone"><a href="${escapeAttr(crumbs[0].href)}" class="breadcrumb-link">Codex</a><span class="breadcrumb-sep text-mem-dim" aria-hidden="true">›</span><a href="${escapeAttr(seriesHref)}" class="breadcrumb-link">${escapeHtml(shortSeries)}</a><span class="breadcrumb-sep text-mem-dim" aria-hidden="true">›</span>${phoneParent}<span class="breadcrumb-phone__current text-white font-medium" aria-current="page">${escapeHtml(currentTitle)}</span></p>`;
  return `<nav aria-label="Breadcrumb" class="mb-5 dive-breadcrumb">
    ${backLink}
    ${phone}
    <ol class="breadcrumb flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-mem-muted">
      ${items}
      <li class="breadcrumb-item flex items-center gap-1">
        <span class="breadcrumb-sep text-mem-dim" aria-hidden="true">›</span>
        <span class="text-white font-medium" aria-current="page">${escapeHtml(currentTitle)}</span>
      </li>
    </ol>
  </nav>`;
}

function getTopicVideoLanguages(topic) {
  if (Array.isArray(topic.video_languages) && topic.video_languages.length) {
    return topic.video_languages.filter((l) => l && Array.isArray(l.videos) && l.videos.length);
  }
  return null;
}

function getDefaultVideos(topic) {
  const langs = getTopicVideoLanguages(topic);
  if (langs?.length) {
    const en = langs.find((l) => l.code === 'en');
    return (en || langs[0]).videos || [];
  }
  return topic.rumble_videos || [];
}

function videoGridClass(count) {
  if (count === 1) return 'dive-video-grid dive-video-grid--1';
  if (count === 2) return 'dive-video-grid dive-video-grid--2';
  return 'dive-video-grid dive-video-grid--3';
}

function mediaFlags(topic) {
  const hasInfographic = !!(topic.infographic_image && String(topic.infographic_image).trim());
  const hasSlide = !!(
    topic.slide_deck_pdf_url &&
    String(topic.slide_deck_pdf_url).trim() &&
    topic.slide_deck_pdf_url !== '#'
  );
  const hasComic = !!(
    topic.comic &&
    topic.comic.reader_href &&
    String(topic.comic.reader_href).trim()
  );
  const hasImmersive = !!(
    topic.immersive_audio &&
    topic.immersive_audio.embed_url &&
    String(topic.immersive_audio.embed_url).trim()
  );
  const hasRadio = !!(
    topic.old_time_radio &&
    topic.old_time_radio.embed_url &&
    String(topic.old_time_radio.embed_url).trim()
  );
  const hasNews = !!(
    topic.news &&
    topic.news.embed_url &&
    String(topic.news.embed_url).trim()
  );
  const hasVideos = getDefaultVideos(topic).length > 0;
  const hasReport = !!(topic.report && String(topic.report).trim() && !topic.report.includes('TODO'));
  return {
    hasInfographic,
    hasSlide,
    hasComic,
    hasImmersive,
    hasRadio,
    hasNews,
    hasMediaPanel: hasInfographic || hasSlide,
    hasVideos,
    hasReport,
    hasAny: hasInfographic || hasSlide || hasVideos || hasReport || hasComic || hasImmersive || hasRadio || hasNews,
  };
}

// "Read the comic" card, built to match the mockup: gold-bordered panel, cover
// thumb left, gold title, page count, short blurb, gold button. The whole card
// is the link to the comic's own reader page; the PDF itself stays on Drive.
// The card appears TWICE on a comic topic: once in the #comic-section zone
// near the top (jumped to by the Comic pill) and once at the end of the report.
// NOTE: every Tailwind class used here must exist in the built tailwind.css —
// the content scan covers scripts/**/*.js (this file) but NOT dive/**/*.html,
// so after changing this card, rebuild with `npm run build:css` and grep the
// built file for each class before pushing, or the cover renders unstyled
// at full size (happened 2026-12-09: w-16/md:w-20 missing from the build).
// Also: .content-card forces flex-direction: column via :where(), so a row
// card needs an explicit flex-row class; and .static-card carries
// border: none !important, so the card must NOT use static-card or the
// inline gold border is killed.
function renderComicCard(comic) {
  if (!comic || !comic.reader_href) return '';
  const href = `${ASSET_BASE}${comic.reader_href}`;
  const cover = comic.cover_image ? withAsset(comic.cover_image) : '';
  const pages = comic.pages ? ` — ${comic.pages} pages` : '';
  const blurb = comic.blurb ? `<p class="comic-card__blurb mt-3">${escapeHtml(comic.blurb)}</p>` : '';
  return `<a href="${escapeAttr(href)}" class="comic-card block mt-8">
        <div class="content-card comic-card__inner p-6 md:p-8 flex flex-row gap-6 items-start" style="border:1px solid var(--accent-gold)">
          ${
            cover
              ? `<img src="${escapeAttr(cover)}" alt="Cover of ${escapeHtml(comic.title || 'the comic')}" class="comic-card__cover shrink-0 w-36 md:w-44 rounded-md" loading="lazy" decoding="async">`
              : ''
          }
          <div class="comic-card__body min-w-0">
            <h3 class="comic-card__title text-2xl md:text-3xl font-semibold" style="color:var(--accent-gold)">${escapeHtml(comic.title || 'Behind the Curtain of Stars')}</h3>
            <p class="comic-card__meta text-lg mt-1" style="color:var(--accent-violet-text)">A 21st Memory Comic${pages}</p>
            ${blurb}
            <span class="btn-primary comic-card__cta inline-block mt-5">Read the comic →</span>
          </div>
        </div>
      </a>`;
}

// Immersive Audio card (Joe, 2026-12-15): compact panel matching the approved
// mockup — vertical cover left with play button + duration badge, title /
// blurb / meta / Play button right. Nothing loads until tapped: the button
// carries the Rumble embed URL and assets/js/immersive-audio.js swaps the
// card body for the vertical player (centred, max ~420px desktop).
// Data: topic.immersive_audio {title, embed_url, watch_url, duration, blurb,
// cover_image, order}. Pages without the field render no pill, no section.
// Compact listen-format card (Joe, 2026-12-22 dive facelift): Immersion,
// Radio and News share one Listen section, cards side by side in a grid
// (stacked on mobile), each labelled with its format. Same play-in-place
// player (data-immersive-play). Data per format: topic.immersive_audio /
// topic.old_time_radio / topic.news {title, embed_url, watch_url,
// duration, blurb, cover_image, order}.
function renderListenCard(item, label, meta, buttonText, ariaVerb) {
  if (!item || !item.embed_url) return '';
  const cover = item.cover_image ? withAsset(item.cover_image) : '';
  const duration = item.duration ? escapeHtml(item.duration) : '';
  const blurb = item.blurb ? `<p class="immersive-card__blurb mt-2" style="font-size:14px">${escapeHtml(item.blurb)}</p>` : '';
  const facts = [duration, 'captioned', 'headphones recommended'].filter(Boolean).join(' · ');
  return `<div class="immersive-card content-card p-4 flex flex-row gap-4 items-start" style="border:1px solid var(--accent-violet-bright)">
          <button type="button" class="immersive-card__cover-wrap shrink-0" data-immersive-play data-embed="${escapeAttr(item.embed_url)}" data-title="${escapeAttr(item.title || label)}" aria-label="${ariaVerb}: ${escapeAttr(item.title || '')}${duration ? ' ' + duration : ''}">
            ${cover ? `<img src="${escapeAttr(cover)}" alt="" class="immersive-card__cover rounded-md" style="width:110px;height:110px" loading="lazy" decoding="async">` : ''}
            <span class="immersive-card__play" aria-hidden="true">▶</span>
            ${duration ? `<span class="immersive-card__duration" aria-hidden="true">${duration}</span>` : ''}
          </button>
          <div class="immersive-card__body min-w-0">
            <p style="color:#B7A6E8;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;margin:0">${label}</p>
            <h3 class="immersive-card__title text-lg font-semibold mt-1" style="color:var(--accent-violet-text)">${escapeHtml(item.title || label)}</h3>
            <p class="immersive-card__meta mt-1" style="color:var(--text-muted);font-size:14px">${meta}</p>
            ${blurb}
            <p class="immersive-card__facts mt-2" style="color:var(--text-muted);font-size:13px">${escapeHtml(facts)}</p>
            <button type="button" class="btn-primary immersive-card__cta inline-block mt-3" data-immersive-play data-embed="${escapeAttr(item.embed_url)}" data-title="${escapeAttr(item.title || label)}">${buttonText}</button>
          </div>
        </div>`;
}
function renderImmersiveCard(audio) {
  return renderListenCard(audio, '🌊 Immersion', '21st Memory Immersion', 'Play immersive audio', 'Play Immersion episode');
}
function renderRadioCard(radio) {
  return renderListenCard(radio, '📻 Radio', '21st Memory Radio', 'Play radio episode', 'Play radio episode');
}
function renderNewsCard(news) {
  return renderListenCard(news, '📰 News', '21st Memory News', 'Play news report', 'Play news report');
}
// One Listen section grouping whichever of Immersion / Radio / News the
// topic carries. Old #immersive-section / #radio-section anchors kept as
// empty spans so existing links still land here.
function renderListenSection(topic, flags) {
  const cards = [
    flags.hasImmersive ? renderImmersiveCard(topic.immersive_audio) : '',
    flags.hasRadio ? renderRadioCard(topic.old_time_radio) : '',
    flags.hasNews ? renderNewsCard(topic.news) : '',
  ].filter(Boolean);
  if (!cards.length) return '';
  const links = [
    flags.hasImmersive ? `<a href="${ASSET_BASE}listen/">All Immersion episodes →</a>` : '',
    flags.hasRadio ? `<a href="${ASSET_BASE}radio/">All radio episodes →</a>` : '',
    flags.hasNews ? `<a href="${ASSET_BASE}news/">All news reports →</a>` : '',
  ].filter(Boolean).join(' · ');
  return `
    <div id="listen-section" class="dive-zone"><span id="immersive-section"></span><span id="radio-section"></span><span id="news-section"></span>
      ${renderSectionHeading('Listen')}
      <div class="max-w-6xl mx-auto px-6">
        <p class="immersive-section__intro">Hear this topic — inside it, dramatised, or reported. Headphones recommended. ${links}</p>
        <div class="listen-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:1rem">
        ${cards.join('\n')}
        </div>
      </div>
    </div>`;
}

function renderJumpPills(flags) {
  const pills = [];
  if (flags.hasMediaPanel) {
    pills.push(
      `<button type="button" data-jump-section="infographics-section" class="btn-jump-pill">Infographic</button>`
    );
  }
  if (flags.hasComic) {
    pills.push(
      `<button type="button" data-jump-section="comic-section" class="btn-jump-pill">Comic</button>`
    );
  }
  if (flags.hasImmersive || flags.hasRadio || flags.hasNews) {
    pills.push(
      `<button type="button" data-jump-section="listen-section" class="btn-jump-pill">Listen</button>`
    );
  }
  if (flags.hasVideos) {
    pills.push(
      `<button type="button" data-jump-section="videos-section" class="btn-jump-pill">Videos</button>`
    );
  }
  if (flags.hasReport) {
    pills.push(
      `<button type="button" data-jump-section="report-section" class="btn-jump-pill">Report</button>`
    );
  }
  if (!pills.length) return '';
  return `<div class="dive-jump-label">Ways into this topic — start anywhere, report is the deep read</div>
    <div class="jump-to-pills dive-section-seg" id="jump-to-pills" role="navigation" aria-label="Topic sections">${pills.join('')}</div>`;
}

/**
 * The homepage's three starter readings ("The farm in three readings") chain into each other.
 * Only these three pages get the strip; series Previous/Next stay as they are.
 */
const STARTER_READINGS = [
  { sourceId: 'revelations', id: 'harvest-toll', title: 'Harvest Toll' },
  { sourceId: 'revelations', id: 'terrarium-seal', title: 'Terrarium Seal' },
  { sourceId: 'ascension', id: 'do-not-react', title: 'Do Not React' },
];

function starterReadingIndex(sourceId, topicId) {
  return STARTER_READINGS.findIndex((r) => r.sourceId === sourceId && r.id === topicId);
}

function renderStarterPath(sourceId, topicId, placement) {
  const idx = starterReadingIndex(sourceId, topicId);
  if (idx < 0) return '';
  const total = STARTER_READINGS.length;
  const next = STARTER_READINGS[idx + 1];
  const nextHref = next ? `${ASSET_BASE}dive/${next.sourceId}/${next.id}.html` : '';
  const steps = STARTER_READINGS.map((r, i) => {
    const state = i < idx ? 'done' : i === idx ? 'current' : 'todo';
    const label = `${String(i + 1).padStart(2, '0')} ${escapeHtml(r.title)}`;
    return i === idx
      ? `<li class="starter-path__step starter-path__step--${state}" aria-current="step">${label}</li>`
      : `<li class="starter-path__step starter-path__step--${state}"><a href="${escapeAttr(`${ASSET_BASE}dive/${r.sourceId}/${r.id}.html`)}">${label}</a></li>`;
  }).join('');
  const kicker = `<p class="starter-path__kicker">The farm · Reading ${idx + 1} of ${total}</p>`;
  if (placement === 'top') {
    const go = next
      ? `<a class="starter-path__next" href="${escapeAttr(nextHref)}">Next reading: ${escapeHtml(next.title)} <span aria-hidden="true">→</span></a>`
      : `<a class="starter-path__next" href="${ASSET_BASE}series-alice.html">After this: Alice <span aria-hidden="true">→</span></a>`;
    return `<nav class="starter-path starter-path--top" aria-label="The farm in three readings">${kicker}<ol class="starter-path__steps">${steps}</ol>${go}</nav>`;
  }
  const body = next
    ? `<h2 class="starter-path__title">Next reading: ${escapeHtml(next.title)}</h2>
      <div class="starter-path__actions"><a class="btn-primary" href="${escapeAttr(nextHref)}">Continue to reading ${idx + 2} <span aria-hidden="true">→</span></a></div>`
    : `<h2 class="starter-path__title">You’ve finished the three readings.</h2>
      <p class="starter-path__lead">Continue with Alice, the foundational series, in reading order. Or open the Codex and follow any thread.</p>
      <div class="starter-path__actions"><a class="btn-primary" href="${ASSET_BASE}series-alice.html">Continue with Alice <span aria-hidden="true">→</span></a><a class="btn-secondary" href="${ASSET_BASE}codex.html">Explore the Codex</a><a class="text-link" href="${ASSET_BASE}index.html#oracle">Ask the 21st Oracle →</a></div>`;
  return `<nav class="starter-path starter-path--end content-card static-card" aria-label="The farm in three readings">${kicker}<ol class="starter-path__steps">${steps}</ol>${body}</nav>`;
}

function renderPrevNext({ prev, next, sourceId }) {
  if (!prev && !next) return '';
  const slot = (entry, direction) => {
    if (!entry) return `<div class="topic-prev-next__slot topic-prev-next__slot--empty"></div>`;
    const href = `${ASSET_BASE}dive/${sourceId}/${entry.item.id}.html`;
    const label = direction === 'prev' ? 'Previous' : 'Next';
    const title = escapeHtml(entry.item.title);
    if (direction === 'prev') {
      return `<a href="${escapeAttr(href)}" class="topic-prev-next__link topic-prev-next__link--prev">
        <span class="topic-prev-next__text"><span class="topic-prev-next__label">${label}</span><span class="topic-prev-next__title">${title}</span></span>
      </a>`;
    }
    return `<a href="${escapeAttr(href)}" class="topic-prev-next__link topic-prev-next__link--next">
      <span class="topic-prev-next__text"><span class="topic-prev-next__label">${label}</span><span class="topic-prev-next__title">${title}</span></span>
    </a>`;
  };
  return `<nav class="topic-prev-next" aria-label="Topic navigation">${slot(prev, 'prev')}${slot(next, 'next')}</nav>
  <p style="text-align:center;margin:1.25rem 0 0"><span style="color:#B7A6E8;font-size:15px;margin-right:.6rem">Another fragment?</span><a href="#random" class="js-random-topic" style="display:inline-block;border:1px solid #4A3577;border-radius:999px;padding:8px 20px;color:#F3EFFF;text-decoration:none;font-weight:700;background:rgba(74,53,119,.35)"><img src="${ASSET_BASE}assets/images/random-die.svg" alt="" width="16" height="16" style="vertical-align:-3px" decoding="async"> Random Topic</a></p>`;
}

function resolveQuiz(topic, sourceId) {
  if (topic.quiz?.href) return topic.quiz;
  const quizFile = path.join(ROOT, 'quiz', sourceId, `${topic.id}.html`);
  if (fs.existsSync(quizFile)) {
    return {
      href: `quiz/${sourceId}/${topic.id}.html`,
      title: topic.title || topic.id,
      description: `Living Truth Quiz on ${topic.title || topic.id}.`,
    };
  }
  return null;
}

/** Avoid "Take the The Spirit Tree Quiz" for titles that already start with The. */
function quizCtaLabel(title) {
  const t = String(title || 'Living Truth').trim();
  if (/^the\b/i.test(t)) return `Take ${t} Quiz`;
  return `Take the ${t} Quiz`;
}

function telegramAside() {
  return `
  <aside class="dive-continue content-card static-card p-6 md:p-8 mt-8" aria-label="Free downloads on Telegram">
    <h2 class="dive-continue__title">Take it with you</h2>
    <p class="dive-continue__lead">
      Every video, slide deck and infographic from this archive is in the 21st Memory Telegram channel — free to download, nothing locked.
    </p>
    <div class="dive-continue__actions">
      <a href="https://t.me/The_21st_Memory" target="_blank" rel="noopener noreferrer" class="btn-primary dive-continue__btn">Join the Telegram</a>
    </div>
  </aside>`;
}

function renderContinueLearning({ sourceId, quiz, lastUpdated, assetBase = ASSET_BASE, hideQuizCta = false }) {
  const quizHref = quiz?.href ? withAsset(String(quiz.href).replace(/^\//, '')) : '';
  let quizBlock = '';
  if (!hideQuizCta) {
    quizBlock = quizHref
      ? `<a href="${escapeAttr(quizHref)}" class="btn-primary dive-continue__btn">
        <span>${escapeHtml(quizCtaLabel(quiz.title || 'Living Truth'))}</span>
      </a>
      ${quiz.description ? `<p class="dive-continue__hint">${escapeHtml(quiz.description)}</p>` : ''}`
      : `<a href="${assetBase}quizzes.html" class="btn-secondary dive-continue__btn">Browse Living Truth Quizzes</a>`;
  }

  return `
  <aside class="dive-continue content-card static-card p-6 md:p-8 mt-8" aria-label="Continue learning">
    <h2 class="dive-continue__title">Continue learning</h2>
    <p class="dive-continue__lead">
      This archive is an AI-assisted bridge. For the source material, sit with the original transmissions.
    </p>
    <div class="dive-continue__actions">
      ${quizBlock}
      <a href="${assetBase}source.html" class="btn-secondary dive-continue__btn">Sit with the Source</a>
      <a href="${assetBase}series-${encodeURIComponent(sourceId)}.html#explore-topics" class="text-link dive-continue__link">More topics in this series →</a>
    </div>
    <p class="dive-continue__oracle">
      <a href="${ORACLE_URL}" target="_blank" rel="noopener noreferrer" class="text-link">Ask the 21st Oracle →</a>
      <span class="dive-continue__oracle-note">Questions answered from this archive. Google account required.</span>
    </p>
    <p class="dive-continue__disclaimer">
      AI may miss higher-dimensional nuance. Prefer the raw transmissions when anything feels incomplete.
      ${lastUpdated ? `<span class="dive-continue__updated"> · Updated ${escapeHtml(formatHeroDate(lastUpdated))}</span>` : ''}
    </p>
  </aside>
  ${telegramAside()}
  <p class="dive-support-note">This topic is free to share. <a href="${assetBase}support.html" class="text-link">Support the archive →</a></p>`;
}

const ORACLE_URL = 'https://notebooklm.google.com/notebook/53f2bdde-0bf2-4399-b713-87e3656ca981';

/**
 * 2.8 — End-of-topic quiz invitation (Lumen P1-3 · Verity P1-9).
 * The quiz button sits at the top of the dive; long reports end many screens later,
 * so every ready topic that has a quiz closes the read → recall loop here.
 */
function renderQuizInvite({ quiz, title }) {
  const quizHref = quiz?.href ? withAsset(String(quiz.href).replace(/^\//, '')) : '';
  if (!quizHref) return '';
  return `
  <aside class="dive-quiz-invite content-card static-card" aria-labelledby="dive-quiz-invite-title">
    <div class="dive-quiz-invite__copy">
      <p class="dive-quiz-invite__kicker">Check your memory</p>
      <h2 class="dive-quiz-invite__title" id="dive-quiz-invite-title">How much of ${escapeHtml(title)} stayed with you?</h2>
      <p class="dive-quiz-invite__lead">Answer the Living Truth quiz for this topic and see what you remember.</p>
    </div>
    <a href="${escapeAttr(quizHref)}" class="btn-primary dive-quiz-invite__btn">${escapeHtml(quizCtaLabel(quiz.title || title || 'Living Truth'))} <span aria-hidden="true">→</span></a>
  </aside>`;
}

/** Coming-soon deck: never repeat the title; say plainly what is on the way. */
function stubDeck(title, description) {
  const d = String(description || '').trim();
  if (!d || d.toLowerCase() === String(title || '').trim().toLowerCase()) {
    return `In preparation: the report, infographics, slide deck and videos for ${title}.`;
  }
  return d;
}

function renderStubActions({ sourceId, assetBase = ASSET_BASE }) {
  return `
  <div class="dive-stub-actions">
    <a href="${assetBase}series-${encodeURIComponent(sourceId)}.html#explore-topics" class="btn-primary dive-continue__btn">Browse ready topics</a>
    <a href="#random" class="btn-secondary dive-continue__btn js-random-topic">Random Topic</a>
    <a href="${assetBase}codex.html" class="btn-secondary dive-continue__btn">Explore the Codex</a>
    <a href="${assetBase}quizzes.html" class="btn-secondary dive-continue__btn">Quizzes</a>
    <a href="${assetBase}network.html" class="btn-secondary dive-continue__btn">Network</a>
  </div>
  ${telegramAside()}`;
}

function renderParticleFacade(rawTitle, posterUrl) {
  const overlay =
    `<div class="video-particle-vignette absolute inset-0 pointer-events-none" aria-hidden="true"></div>` +
    `<div class="absolute inset-0 flex items-center justify-center z-10 pointer-events-none" aria-hidden="true">` +
    `<div class="play-button">` +
    `<svg viewBox="0 0 24 24" fill="currentColor" class="play-button__icon" aria-hidden="true">` +
    `<path d="M8 5v14l11-7z"/></svg></div></div>`;
  const thumb = String(posterUrl || '').trim();
  const src = /^https?:\/\//i.test(thumb) ? thumb : `${ASSET_BASE}images/video-poster.webp`;
  return (
    `<img src="${escapeAttr(src)}" alt="${escapeAttr(rawTitle)}" class="video-poster-img absolute inset-0 w-full h-full object-cover" width="1280" height="720" loading="lazy" decoding="async">` +
    overlay
  );
}

function renderVideos(videos) {
  if (!videos?.length) return '';
  return videos
    .map((video) => {
      const rawTitle = video.title || 'Video transmission';
      const title = escapeHtml(rawTitle);
      const embed = escapeAttr(video.embed_url || '');
      const posterUrl = video.poster_url || '';
      const posterAttr = posterUrl ? ` data-poster-url="${escapeAttr(posterUrl)}"` : '';
      let descText = String(video.description || '').trim();
      if (descText.toLowerCase().startsWith(rawTitle.toLowerCase())) {
        descText = descText.slice(rawTitle.length).replace(/^\s*[—–\-:]\s*/, '').trim();
        if (descText) descText = descText.charAt(0).toUpperCase() + descText.slice(1);
      }
      const desc = descText
        ? `<p class="dive-video-card__desc">${escapeHtml(descText)}</p>`
        : '';
      return `<article class="dive-video-card content-card static-card">
        <div class="dive-video-card__frame">
          <div class="video-poster-wrap"
               data-rumble-embed="${embed}"
               data-video-title="${title}"${posterAttr}
               role="button" tabindex="0"
               aria-label="Play video: ${title}">
            ${renderParticleFacade(rawTitle, posterUrl)}
          </div>
        </div>
        <div class="dive-video-card__body">
          <h3 class="dive-video-card__title">${title}</h3>
          ${desc}
        </div>
      </article>`;
    })
    .join('\n');
}

function renderVideoLanguageBar(languages) {
  if (!languages || languages.length < 2) return '';
  const options = languages
    .map((lang) => {
      const code = escapeAttr(lang.code || '');
      const label = escapeHtml(lang.native_label || lang.label || lang.code || '');
      return `<option value="${code}">${label}</option>`;
    })
    .join('');
  // Prevent </script> breakout inside JSON payload
  const json = JSON.stringify(languages).replace(/</g, '\\u003c');
  return `
        <div class="video-lang-bar" id="video-lang-bar">
          <label class="video-lang-bar__label" for="video-lang-select">Watch in</label>
          <div class="video-lang-bar__control">
            <select id="video-lang-select" class="video-lang-select" aria-label="Watch in">
              ${options}
            </select>
          </div>
        </div>
        <script type="application/json" id="video-languages-data">${json}</script>`;
}

// YouTube series playlists (created 2026-11-18; backfilled nightly). The note
// sits under the Videos heading so viewers find the dubbed versions.
const YOUTUBE_SERIES_PLAYLISTS = {
  revelations: 'PLTZpP_YFOWk4',
  alice: 'PLNoPcsdMA9C8',
  breakdown: 'PLJF-P3i-gj2Q',
  ascension: 'PLRr13kkNGPxM',
  'special-requests': 'PLE66cubpiLyw',
};

function renderYouTubePlaylistNote(sourceId) {
  const playlistId = YOUTUBE_SERIES_PLAYLISTS[sourceId];
  if (!playlistId) return '';
  return `
        <p class="yt-dub-note"><a href="https://www.youtube.com/playlist?list=${playlistId}" target="_blank" rel="noopener noreferrer">Watch this series on YouTube</a> — every video dubbed into 20 languages. Tap the settings gear on any video, then Audio track, to hear it in yours.</p>`;
}

function buildJsonLd({ title, description, url, image, sourceTitle, sourceId, dateModified, isStub }) {
  if (isStub) return '';
  const graph = [
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: seoBrand.name,
      url: BASE_URL,
      logo: seoBrand.logo,
    },
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      name: seoBrand.name,
      url: `${BASE_URL}/`,
      publisher: { '@id': `${BASE_URL}/#organization` },
    },
    {
      '@type': 'Person',
      '@id': `${BASE_URL}/#joe-wimberly`,
      name: 'Joe Wimberly',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Codex', item: `${BASE_URL}/codex.html` },
        { '@type': 'ListItem', position: 3, name: sourceTitle, item: `${BASE_URL}/series-${encodeURIComponent(sourceId)}.html` },
        { '@type': 'ListItem', position: 4, name: title, item: url },
      ],
    },
    {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: title,
      description,
      image,
      mainEntityOfPage: url,
      isPartOf: { '@id': `${BASE_URL}/#website` },
      author: { '@id': `${BASE_URL}/#joe-wimberly` },
      publisher: { '@id': `${BASE_URL}/#organization` },
      dateModified: dateModified || undefined,
      inLanguage: 'en-US',
    },
  ];
  return `<script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2)}
</script>`;
}

function buildPage({
  sourceId,
  sourceTitle,
  topic,
  topicPath,
  isStubTopic,
  prev,
  next,
  lastUpdated,
}) {
  const title = topic.title || topic.id;
  const description =
    topic.description ||
    `AI-decoded deep-dive on ${title} from the ${sourceTitle} transmission in the 21st Memory archive.`;
  // Meta/OG/Twitter only — keep body description unchanged when topic text is short.
  const metaDescription = /21st Memory/i.test(description)
    ? description
    : `${description.replace(/\s+$/, '')} — from the 21st Memory archive.`;
  // Short search title: the series is already in the breadcrumb, JSON-LD and page.
  const pageTitle = `${title} | 21st Memory`;
  const canonical = diveUrl(sourceId, topic.id);
  // 1200x630 share card from scripts/generate-share-cards.py; falls back to the topic art.
  const shareCardRel = `images/og/${sourceId}/${topic.id}.jpg`;
  const hasShareCard = fs.existsSync(path.join(ROOT, shareCardRel));
  const ogImage = hasShareCard
    ? `${absoluteImage(shareCardRel)}?v=${shareCardVersion(shareCardRel)}`
    : absoluteImage(topic.topic_image || topic.infographic_image || 'images/og-default.webp');
  const ogImageMeta = hasShareCard
    ? `\n    <meta property="og:image:type" content="image/jpeg">\n    <meta property="og:image:width" content="1200">\n    <meta property="og:image:height" content="630">`
    : '';
  const flags = mediaFlags(topic);
  const readingTime = flags.hasReport ? estimateReadingTime(topic.report) : '';
  const heroImageRel = (topic.topic_image || topic.infographic_image || '').replace(/\\/g, '/');
  const heroImage = heroImageRel ? withAsset(heroImageRel) : '';
  // Clear banner image above the hero copy (no tint). width/height reserve a 16:9 box
  // to avoid CLS; CSS aspect-ratio + object-fit: cover set the real crop per breakpoint.
  // Essence (main root) topics use a split hero: copy left, portrait art right (desktop).
  const isEssence = Boolean(topic.is_main_root) || topic.id === 'essence-of-the-transmission';
  const heroDims = heroImage ? heroArtSize(heroImageRel) : null;
  const isPortraitArt = Boolean(heroDims && heroDims[0] / heroDims[1] < 1.2);
  const heroClass = heroImage
    ? ` deep-dive-hero--banner${isEssence ? ' deep-dive-hero--split' : ''}${isPortraitArt ? ' deep-dive-hero--portrait' : ''}`
    : '';
  const heroZoom = `<button type="button" class="hero-zoom-btn" data-hero-zoom aria-label="View full image"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></button>`;
  // Phones load a smaller copy of the topic art; desktop + the zoom lightbox keep the full file.
  const heroSrcset = topic.topic_image && heroImage
    ? topicSrcset(String(topic.topic_image).replace(/\\/g, '/'), (p) => withAsset(p))
    : '';
  const heroSrcsetAttrs = heroSrcset
    ? ` srcset="${escapeAttr(heroSrcset)}" sizes="(max-width: 719px) calc(100vw - 48px), (max-width: 1199px) calc(100vw - 64px), 1104px" data-full-src="${escapeAttr(heroImage)}"`
    : '';
  const heroBanner = heroImage
    ? `<figure class="deep-dive-hero-banner"${isPortraitArt ? ` style="--hero-art:url('${escapeAttr(heroImage)}')"` : ''}><img class="deep-dive-hero-banner__img" src="${escapeAttr(heroImage)}"${heroSrcsetAttrs} alt="" width="1600" height="900" fetchpriority="high" decoding="async">${heroZoom}</figure>`
    : '';
  const robots = isStubTopic ? '    <meta name="robots" content="noindex,follow">\n' : '';
  const quiz = resolveQuiz(topic, sourceId);
  const quizHref = quiz?.href ? withAsset(String(quiz.href).replace(/^\//, '')) : '';

  const breadcrumbs = renderBreadcrumbs({
    sourceId,
    sourceTitle,
    topicPath: topicPath.map((p) => p),
    currentTitle: title,
  });

  let bodyMain = '';

  if (isStubTopic || !flags.hasAny) {
    bodyMain = `
    <div class="max-w-6xl mx-auto px-6 page-shell pb-4">
      <div id="lesson-header" class="mb-10">
        ${breadcrumbs}${renderStarterPath(sourceId, topic.id, 'top')}
        <div class="deep-dive-hero${heroClass}">
${heroBanner}
          <div class="deep-dive-hero-content deep-dive-hero-content--stub">
            <div class="deep-dive-hero-copy">
            <p class="page-hero-eyebrow">${escapeHtml(sourceTitle)} · Coming soon</p>
            <h1 class="page-hero-title--dive">${escapeHtml(title)}</h1>
            <div class="deep-dive-hero-accent" aria-hidden="true"></div>
            <p class="text-[17px] text-mem-secondary max-w-[52ch] leading-relaxed mt-4">${escapeHtml(stubDeck(title, description))}</p>
            <div class="mt-8 flex flex-wrap gap-3">
              <a href="${ASSET_BASE}codex.html" class="btn-secondary btn-secondary--sm">← Back to Codex</a>
              <a href="${ASSET_BASE}series-${encodeURIComponent(sourceId)}.html#explore-topics" class="btn-secondary btn-secondary--sm">← Back to Topics</a>
            </div>
            </div>
          </div>
        </div>
      </div>
      <div class="max-w-2xl mx-auto text-center py-16 px-6">
        <h2 class="text-3xl font-semibold tracking-tighter mb-4">This topic is being prepared</h2>
        <p class="text-mem-soft text-lg leading-relaxed mb-8">
          More on ${escapeHtml(title)} is being added to the archive. Everything marked ready is open now — keep reading with a ready topic in this series, let Random Topic choose, or explore the Codex.
        </p>
        ${flags.hasComic ? `<div class="mt-8 mb-8 text-left">${renderComicCard(topic.comic)}</div>` : ''}
        ${renderStubActions({ sourceId })}
        <div class="text-xs text-mem-dim tracking-wide mt-8">In preparation</div>
      </div>
    </div>`;
  } else {
    const reportHtml = flags.hasReport ? renderMarkdown(topic.report) : '';
    const infographicSrc = flags.hasInfographic ? withAsset(topic.infographic_image) : '';
    const pdfPreview = topic.pdf_preview_image ? withAsset(topic.pdf_preview_image) : '';
    const continueBlock = renderContinueLearning({
      sourceId,
      quiz,
      lastUpdated,
      hideQuizCta: Boolean(quiz),
    });

    bodyMain = `
    <div class="max-w-6xl mx-auto px-6 page-shell dive-hero-shell">
      <div id="lesson-header">
        ${breadcrumbs}${renderStarterPath(sourceId, topic.id, 'top')}
        <div class="deep-dive-hero${heroClass}">
${heroBanner}
          <div class="deep-dive-hero-content">
            <div class="deep-dive-hero-copy">
            ${renderHeroMeta({ sourceTitle, readingTime, lastUpdated })}
            <h1 class="page-hero-title--dive">${escapeHtml(title)}</h1>
            <div class="deep-dive-hero-accent" aria-hidden="true"></div>
            ${renderHeroDeck(description)}
            </div>
            <div class="dive-hero-actions">
              ${renderJumpPills(flags)}
              ${
                quizHref
                  ? `<div class="deep-dive-quiz-cta">
                <a href="${escapeAttr(quizHref)}" class="btn-primary deep-dive-quiz-cta__btn">
                  <span>${escapeHtml(quizCtaLabel(quiz.title || 'Living Truth'))}</span>
                </a>
              </div>`
                  : ''
              }
              <nav class="dive-hero-links" aria-label="Topic links">
                <a href="${ASSET_BASE}codex.html#codex-pill" class="dive-hero-link">Codex</a>
                <span class="dive-hero-link-sep" aria-hidden="true">·</span>
                <a href="${ASSET_BASE}series-${encodeURIComponent(sourceId)}.html#explore-topics" class="dive-hero-link">Topics</a>
                <span class="dive-hero-link-sep" aria-hidden="true">·</span>
                <a href="${ASSET_BASE}source.html" class="dive-hero-link">Source</a>
                <span class="dive-hero-link-sep" aria-hidden="true">·</span>
                <a href="${ASSET_BASE}network.html" class="dive-hero-link">Network</a>
                <span class="dive-hero-link-sep" aria-hidden="true">·</span>
                ${renderShareMenu({ canonical, title })}
              </nav>
            </div>
          </div>
        </div>
      </div>
    </div>

    ${
      flags.hasMediaPanel
        ? `
    <div id="infographics-section" class="dive-zone">
    ${renderSectionHeading('Infographics & slide decks')}
    <div class="max-w-6xl mx-auto px-6">
      <div class="dive-media-grid grid md:grid-cols-12 gap-6">
        ${
          flags.hasInfographic
            ? renderPlateCard({
                kind: 'plate',
                src: infographicSrc,
                rel: topic.infographic_image,
                alt: `${title} infographic`,
                action: 'Expand',
                solo: !flags.hasSlide,
              })
            : ''
        }
        ${
          flags.hasSlide
            ? renderPlateCard({
                kind: 'deck',
                src: pdfPreview,
                alt: `Slide deck preview — ${title}`,
                href: topic.slide_deck_pdf_url,
                action: 'Open PDF',
                solo: !flags.hasInfographic,
              })
            : ''
        }
      </div>
    </div>
    </div>`
        : ''
    }

    ${
      flags.hasComic
        ? `
    <div id="comic-section" class="dive-zone">
      ${renderSectionHeading('Comic')}
      <div class="max-w-6xl mx-auto px-6">
        ${renderComicCard(topic.comic)}
      </div>
    </div>`
        : ''
    }

    ${renderListenSection(topic, flags)}

    ${
      flags.hasVideos
        ? (() => {
            const defaultVideos = getDefaultVideos(topic);
            const videoLangs = getTopicVideoLanguages(topic);
            return `
    <div id="videos-section" class="dive-zone">
      ${renderSectionHeading('Videos')}
      <div class="max-w-6xl mx-auto px-6">
        ${renderVideoLanguageBar(videoLangs)}
        ${renderYouTubePlaylistNote(sourceId)}
        <div id="videos-container" class="${videoGridClass(defaultVideos.length)}">
          ${renderVideos(defaultVideos)}
        </div>
      </div>
    </div>`;
          })()
        : ''
    }

    ${
      flags.hasReport
        ? `
    <div id="report-section" class="dive-zone">
      ${renderSectionHeading('Deep dive report')}
      <div class="max-w-6xl mx-auto px-6">
        <div class="content-card static-card lesson-content-card dive-report-card p-8 md:p-12 lg:p-16">
          <div class="report-print-banner" aria-hidden="true">
            <img src="${escapeAttr(ASSET_BASE + 'images/21st-mark.webp')}" alt="" class="report-print-banner__mark" width="40" height="40" />
            <div class="report-print-banner__copy">
              <div class="report-print-banner__kicker">21st Memory · Decoded report</div>
              <div class="report-print-banner__title">${escapeHtml(title)}</div>
              <div class="report-print-banner__url">${escapeHtml(canonical)}</div>
            </div>
          </div>
          ${renderFolioMasthead({ sourceTitle, readingTime })}
          ${renderStudyToolbar()}
          <div id="report-toc-mobile" class="report-toc-mobile" hidden></div>
          <div class="report-layout">
            <aside id="report-toc" class="report-toc" hidden></aside>
            <div class="report-main">
              <div id="report-container" class="report-prerendered">
                ${reportHtml}
              </div>
            </div>
          </div>
        </div>
        ${renderStarterPath(sourceId, topic.id, 'end')}${renderPrevNext({ prev, next, sourceId })}
        ${renderQuizInvite({ quiz, title })}
        ${continueBlock}
      </div>
    </div>`
        : `<div class="max-w-6xl mx-auto px-6 mb-12">${renderStarterPath(sourceId, topic.id, 'end')}${renderPrevNext({ prev, next, sourceId })}${renderQuizInvite({ quiz, title })}${continueBlock}</div>`
    }`;
  }

  const jsonLd = buildJsonLd({
    title,
    description,
    url: canonical,
    image: absoluteImage(topic.topic_image || topic.infographic_image || 'images/og-default.webp'), // article art, not the text card
    sourceTitle,
    sourceId,
    dateModified: lastUpdated || today(),
    isStub: isStubTopic,
  });

  return `<!DOCTYPE html>
<html lang="en" style="color-scheme:dark;background-color:#0F0A1F">
<head>
    <meta charset="UTF-8">
    <meta name="color-scheme" content="dark">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(pageTitle)}</title>
    <meta name="description" content="${escapeAttr(metaDescription)}">
    <meta name="application-name" content="21st Memory">
    <meta name="theme-color" content="#0F0A1F">
${robots}    <link rel="canonical" href="${canonical}">
    <link rel="home" href="${BASE_URL}/">
    <link rel="icon" href="${BASE_URL}/images/favicon.webp?v=20260811b" type="image/webp">
    <link rel="icon" href="${BASE_URL}/images/favicon-48.png?v=20260811b" type="image/png" sizes="48x48">
    <link rel="apple-touch-icon" href="${BASE_URL}/images/apple-touch-icon.png?v=20260811b">
    <link rel="manifest" href="https://21stmemory.com/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta property="og:type" content="article">
    <meta property="og:url" content="${canonical}">
    <meta property="og:site_name" content="21st Memory">
    <meta property="og:locale" content="en_US">
    <meta property="og:title" content="${escapeAttr(pageTitle)}">
    <meta property="og:description" content="${escapeAttr(metaDescription)}">
    <meta property="og:image" content="${escapeAttr(ogImage)}">${ogImageMeta}
    <meta property="og:image:alt" content="${escapeAttr(title)} — 21st Memory">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="${escapeAttr(seoBrand.twitterSite || '@The21stMemory')}">
    <meta name="twitter:title" content="${escapeAttr(pageTitle)}">
    <meta name="twitter:description" content="${escapeAttr(metaDescription)}">
    <meta name="twitter:image" content="${escapeAttr(ogImage)}">
    <meta name="twitter:image:alt" content="${escapeAttr(title)} — 21st Memory">
${jsonLd}
        <!-- Critical paint: solid vault color before main.css (prevents white flash) -->
    <style>html,body{background-color:#0F0A1F;color-scheme:dark}body{padding-top:calc(5rem + env(safe-area-inset-top,0px))}.deep-dive-hero,.deep-dive-hero-bg{background-color:#0F0A1F}.deep-dive-hero{min-height:22rem}@media (min-width:768px){.deep-dive-hero{min-height:30rem}}</style>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${ASSET_BASE}assets/css/main.min.css?v=37" as="style">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/fonts.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/tailwind.css">
    <link rel="stylesheet" href="${ASSET_BASE}assets/css/main.min.css?v=37">
</head>
<body class="cosmic-bg page-interior" data-dive-static="true" data-source="${escapeAttr(sourceId)}" data-topic="${escapeAttr(topic.id)}">
    <div id="reading-progress" class="reading-progress" aria-hidden="true" hidden>
        <div class="reading-progress-fill"></div>
    </div>
    <a href="#main" class="skip-link">Skip to content</a>
    ${navbarHTML}
    <main id="main">
${bodyMain}
    </main>

    <div id="infographic-modal" role="dialog" aria-modal="true" aria-hidden="true" aria-label="Full size plate viewer" class="hidden fixed inset-0 z-[100] flex items-center justify-center p-2 md:p-4">
        <div id="infographic-modal-inner" class="relative w-full max-w-[98vw] md:max-w-[96vw] max-h-[96vh]">
            <div id="infographic-modal-viewport" class="infographic-modal-viewport">
                <img id="modal-image" alt="Full size plate" class="infographic-modal-image">
            </div>
            <button type="button" id="infographic-modal-close" class="icon-control icon-control--close dive-plate-modal-close" aria-label="Close plate">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12"/>
              </svg>
            </button>
            <div class="dive-plate-modal-hint md:hidden">Pinch or scroll to zoom · Drag to pan</div>
        </div>
    </div>

    ${footerHTML}
    <script src="${ASSET_BASE}assets/js/icons.js" defer></script>
    <script src="${ASSET_BASE}assets/js/topics-utils.js?v=1" defer></script>
    <script src="${ASSET_BASE}assets/js/shared.js?v=15" defer></script>
    <script src="${ASSET_BASE}assets/js/dive-static.js?v=4" defer></script>${flags.hasImmersive || flags.hasRadio || flags.hasNews ? `\n    <script src="${ASSET_BASE}assets/js/immersive-audio.js?v=2" defer></script>` : ''}
</body>
</html>
`;
}

function loadSource(sourceId) {
  const indexPath = path.join(ROOT, 'data', `${sourceId}-topics-index.json`);
  if (!fs.existsSync(indexPath)) return null;
  const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const walked = walkTopics(indexData.topics || []);
  const enriched = walked.map(({ item, path: topicPath }) => {
    const contentPath = path.join(ROOT, 'data', `${sourceId}-topics`, `${item.id}.json`);
    let content = {};
    let lastUpdated = today();
    if (fs.existsSync(contentPath)) {
      content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
      // Last real change to this topic's content (git), not the build day.
      lastUpdated = lastChanged(contentPath);
    }
    const topic = { ...item, ...content, id: item.id, title: item.title || content.title || item.id };
    const stub = isStub(item, content);
    return { item: topic, path: topicPath, isStub: stub, content, lastUpdated };
  });
  return {
    sourceId,
    sourceTitle: indexData.title || sourceId,
    entries: enriched,
  };
}

function rimrafDir(dir) {
  if (!fs.existsSync(dir)) return;
  fs.rmSync(dir, { recursive: true, force: true });
}

function parseOnlyArg(argv) {
  const only = [];
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--only' && argv[i + 1]) {
      const raw = argv[++i];
      const slash = raw.indexOf('/');
      if (slash < 1) throw new Error(`--only expects source/id (got ${raw})`);
      only.push({ source: raw.slice(0, slash), id: raw.slice(slash + 1) });
    }
  }
  return only;
}

function writeDivePage(bundle, entry) {
  const { prev, next } = findAdjacent(bundle.entries, entry.item.id);
  const html = buildPage({
    sourceId: bundle.sourceId,
    sourceTitle: bundle.sourceTitle,
    topic: entry.item,
    topicPath: entry.path,
    isStubTopic: entry.isStub,
    prev,
    next,
    lastUpdated: entry.lastUpdated,
  });
  const outDir = path.join(OUT_ROOT, bundle.sourceId);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${entry.item.id}.html`);
  fs.writeFileSync(outFile, html, 'utf8');
  return {
    sourceId: bundle.sourceId,
    topicId: entry.item.id,
    path: `/${divePath(bundle.sourceId, entry.item.id)}`,
    live: !entry.isStub,
    title: entry.item.title,
    ...(entry.item.added ? { added: entry.item.added } : {}),
  };
}

const LATEST_COUNT = 12;

/**
 * data/latest.json — slim homepage feed built from the dated manifest:
 *   recent:   newest live topics by `added` (desc). A published parent counts
 *             even when it still has coming-soon children.
 *   featured: "Start here" picks resolved from data/home-featured.json
 * home.js renders both; nothing on the client crawls topic files or git.
 */
function writeLatest(pages) {
  const byKey = new Map();
  const seriesTitle = {};
  const sourcesData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sources.json'), 'utf8'));
  const sourceOrder = (sourcesData.sources || []).map((s) => s.id);
  for (const sourceId of sourceOrder) {
    const bundle = loadSource(sourceId);
    if (!bundle) continue;
    seriesTitle[sourceId] = bundle.sourceTitle;
    for (const e of bundle.entries) {
      const key = `${sourceId}/${e.item.id}`;
      byKey.set(key, e.item);
    }
  }
  const card = (p) => {
    const item = byKey.get(`${p.sourceId}/${p.topicId}`) || {};
    return {
      sourceId: p.sourceId,
      topicId: p.topicId,
      series: seriesTitle[p.sourceId] || p.sourceId,
      title: p.title,
      description: item.description || '',
      topic_image: item.topic_image || '',
      path: p.path.replace(/^\//, ''),
      added: p.added || '',
    };
  };

  const dated = pages
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.live && p.added)
    .sort((a, b) => compareAddedDesc(a.p.added, b.p.added) || b.i - a.i)
    .map(({ p }) => card(p));
  const recent = dated.slice(0, LATEST_COUNT);
  const shelf = dated.slice(0, 6);

  let featured = [];
  const featuredPath = path.join(ROOT, 'data', 'home-featured.json');
  if (fs.existsSync(featuredPath)) {
    const cfg = JSON.parse(fs.readFileSync(featuredPath, 'utf8'));
    for (const pick of cfg.featured || []) {
      const page = pages.find((p) => p.sourceId === pick.source && p.topicId === pick.topic);
      if (!page || !page.live) {
        throw new Error(`home-featured.json: ${pick.source}/${pick.topic} is not a live dive page`);
      }
      const c = card(page);
      if (pick.blurb) c.description = pick.blurb;
      featured.push(c);
    }
  }

  fs.writeFileSync(
    path.join(ROOT, 'data', 'latest.json'),
    JSON.stringify({ recent, shelf, featured }, null, 2) + '\n',
    'utf8'
  );
  console.log(`latest.json — ${recent.length} recent, ${shelf.length} shelf, ${featured.length} featured`);
}

function patchManifest(pages) {
  const manifestPath = path.join(ROOT, 'data', 'dive-manifest.json');
  let manifest = { pages: [] };
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch {
      manifest = { pages: [] };
    }
  }
  if (!Array.isArray(manifest.pages)) manifest.pages = [];
  for (const page of pages) {
    const idx = manifest.pages.findIndex(
      (p) => p.sourceId === page.sourceId && p.topicId === page.topicId
    );
    if (idx >= 0) manifest.pages[idx] = page;
    else manifest.pages.push(page);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

/**
 * @param {{ only?: Array<{ source: string, id: string }> }} [opts]
 *   If `only` is set, rebuild those topics plus live prev/next neighbors.
 *   Does not delete other dive pages or restamp their dates.
 */
function buildDives({ only = [] } = {}) {
  const sourcesPath = path.join(ROOT, 'data', 'sources.json');
  const sourcesData = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'));
  const sources = (sourcesData.sources || []).map((s) => s.id);
  const incremental = only.length > 0;

  if (!incremental) {
    rimrafDir(OUT_ROOT);
  }
  fs.mkdirSync(OUT_ROOT, { recursive: true });

  if (incremental) {
    const rebuilt = [];
    const seen = new Set();
    for (const spec of only) {
      const bundle = loadSource(spec.source);
      if (!bundle) throw new Error(`Unknown source ${spec.source}`);
      const entry = bundle.entries.find((e) => e.item.id === spec.id);
      if (!entry) throw new Error(`${spec.id} not found in ${spec.source} index`);
      const { prev, next } = findAdjacent(bundle.entries, spec.id);
      for (const target of [entry, prev, next]) {
        if (!target) continue;
        const key = `${bundle.sourceId}/${target.item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rebuilt.push(writeDivePage(bundle, target));
        console.log(`Rebuilt dive/${key}.html${target === entry ? '' : ' (neighbor)'}`);
      }
    }
    patchManifest(rebuilt);
    writeLatest(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'dive-manifest.json'), 'utf8')).pages);
    console.log(`build-static-dives incremental — ${rebuilt.length} page(s)`);
    return { incremental: true, pages: rebuilt };
  }

  let liveCount = 0;
  let stubCount = 0;
  const manifest = { pages: [] };

  // Series marked titles_only in sources.json (the Master Mind Map) list their
  // coming-soon nodes as plain titles: no stub pages until a report is published.
  const titlesOnly = new Set((sourcesData.sources || []).filter((s) => s.titles_only).map((s) => s.id));

  for (const sourceId of sources) {
    const bundle = loadSource(sourceId);
    if (!bundle) {
      console.warn(`Skip source ${sourceId}: index missing`);
      continue;
    }

    for (const entry of bundle.entries) {
      if (entry.isStub && titlesOnly.has(sourceId)) continue;
      const page = writeDivePage(bundle, entry);
      if (entry.isStub) stubCount++;
      else liveCount++;
      manifest.pages.push(page);
    }
    console.log(
      `${sourceId}: ${bundle.entries.length} pages (${bundle.entries.filter((e) => !e.isStub).length} live)`
    );
  }

  fs.writeFileSync(
    path.join(ROOT, 'data', 'dive-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );
  writeLatest(manifest.pages);

  console.log(
    `build-static-dives complete — ${liveCount} live, ${stubCount} stub → dive/`
  );
  return { incremental: false, liveCount, stubCount };
}

if (require.main === module) {
  buildDives({ only: parseOnlyArg(process.argv) });
}

module.exports = { buildDives, parseOnlyArg, writeLatest };
