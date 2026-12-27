// Topics page — source viewer with filtering, sorting, and progress

const debouncedRenderTopicsList = TopicUtils.debounce(() => {
  renderTopicsList();
  syncTopicsUrlFromState();
}, 250);

let topicsPageState = {
  sourceId: 'alice',
  data: null,
  stats: { live: 0, total: 0 },
  filters: { status: 'all', category: 'all', search: '' }
};

function syncTopicsUrlFromState() {
  const { status, category, search } = topicsPageState.filters;
  // Series pages (series-{id}.html) already name the series in the path — no ?source=
  const onSeriesPage = !!document.documentElement.getAttribute('data-series-id');
  TopicUtils.replaceUrlParams({
    source: onSeriesPage ? null : topicsPageState.sourceId,
    status,
    category,
    q: search
  });
}

function applyTopicsFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get('status');
  const category = params.get('category');
  const q = params.get('q');
  if (status === 'all' || status === 'ready' || status === 'soon') {
    topicsPageState.filters.status = status;
  }
  if (category) {
    topicsPageState.filters.category = category;
  }
  if (typeof q === 'string') {
    topicsPageState.filters.search = q;
  }
}

function topicImageFallbackHtml() {
  const icon = typeof renderSiteIcon === "function" ? renderSiteIcon("archive", "card-icon-sm") : "";
  return `<div class="topic-image-fallback">${icon}<span>Image unavailable</span></div>`;
}

function topicImageComingSoonHtml({ compact = false } = {}) {
  const icon = typeof renderSiteIcon === "function" ? renderSiteIcon("archive", compact ? "card-icon-sm" : "card-icon-sm") : "";
  if (compact) {
    return `<div class="topic-image-fallback topic-image-fallback--soon topic-image-fallback--compact" title="Coming soon">${icon}</div>`;
  }
  return `<div class="topic-image-fallback topic-image-fallback--soon">${icon}<span>Coming soon</span></div>`;
}

// sizes allow for object-fit: cover cropping 16:9 art into square / tall boxes
const TOPIC_THUMB_SIZES = '(max-width: 639px) 126px, 480px';
const TOPIC_MAIN_ROOT_SIZES = '(max-width: 719px) 440px, 580px';
const SERIES_HERO_SIZES = '(max-width: 899px) calc(100vw - 48px), 460px';
const SERIES_HERO_ZOOM = '<button type="button" class="hero-zoom-btn" data-series-hero-zoom aria-label="View full image"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></button>';

function seriesHeroArtHtml(sourceId, src, { alt = '', eager = false } = {}) {
  if (!src) return '';
  const encoded = TopicUtils.encodeAssetPath(src);
  const srcset = typeof seriesHeroSrcsetAttrs === 'function'
    ? seriesHeroSrcsetAttrs(sourceId, src, SERIES_HERO_SIZES)
    : '';
  const loading = eager ? ' loading="eager" data-img-fallback' : ' fetchpriority="high"';
  return `<img src="${encoded}"${srcset} data-full-src="${encoded}" alt="${TopicUtils.escapeAttr(alt)}" class="source-hero-img" width="640" height="800"${loading} decoding="async" style="background-color:#0F0A1F">${SERIES_HERO_ZOOM}`;
}

function initSeriesHeroLightbox() {
  if (initSeriesHeroLightbox.ready || typeof HTMLDialogElement === 'undefined') return;
  initSeriesHeroLightbox.ready = true;
  let dialog = null;
  let img = null;
  let returnFocus = null;

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'hero-lightbox';
    dialog.setAttribute('aria-label', 'Full image');
    dialog.innerHTML = '<button type="button" class="hero-lightbox__close" aria-label="Close">\u00d7</button><img class="hero-lightbox__img" alt="">';
    document.body.appendChild(dialog);
    img = dialog.querySelector('img');
    const closeBtn = dialog.querySelector('.hero-lightbox__close');
    closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('hero-lightbox-open');
      if (returnFocus) returnFocus.focus();
    });
  }

  function openFrom(trigger, heroImg) {
    const src = heroImg?.dataset.fullSrc || heroImg?.getAttribute('src');
    if (!src) return;
    if (!dialog) build();
    returnFocus = trigger;
    img.src = src;
    img.alt = (heroImg?.alt || document.querySelector('h1')?.textContent || '').trim();
    document.body.classList.add('hero-lightbox-open');
    dialog.showModal();
    dialog.querySelector('.hero-lightbox__close').focus();
  }

  document.addEventListener('click', (event) => {
    const zoom = event.target.closest('[data-series-hero-zoom]');
    const heroImg = event.target.closest('.source-hero-img');
    if (!zoom && !heroImg) return;
    const media = (zoom || heroImg).closest('.source-hero-media');
    const image = media?.querySelector('.source-hero-img');
    if (!image) return;
    event.preventDefault();
    openFrom(zoom || image, image);
  });
}

function renderTopicImage(topicImage, alt, { loading = "lazy", isPlaceholder = false, compact = false, deferred = false, sizes = '' } = {}) {
  const hasArt = topicImage && !TopicUtils.isPlaceholderImage(topicImage);
  if (!hasArt) {
    return isPlaceholder ? topicImageComingSoonHtml({ compact }) : topicImageFallbackHtml();
  }
  const srcAttr = deferred ? 'data-deferred-src' : 'src';
  const srcsetAttrs = !deferred && sizes && typeof topicImageSrcsetAttrs === 'function'
    ? topicImageSrcsetAttrs(topicImage, sizes)
    : '';
  return `<img ${srcAttr}="${TopicUtils.encodeAssetPath(topicImage)}"${srcsetAttrs} alt="${TopicUtils.escapeAttr(alt)}" class="topic-card-img w-full h-full object-cover" loading="${loading}">`;
}

function setupTopicImageFallbacks(container) {
  if (!container) return;
  container.querySelectorAll(".topic-card-img").forEach(img => {
    img.addEventListener("error", () => {
      const wrap = document.createElement("div");
      wrap.innerHTML = topicImageFallbackHtml();
      const fallback = wrap.firstElementChild;
      if (fallback) img.replaceWith(fallback);
      if (typeof hydrateSiteIcons === "function") hydrateSiteIcons(wrap);
    }, { once: true });
  });
}

function shouldShowTopic(item, statusFilter) {
  if (statusFilter === 'ready') return !item.is_placeholder;
  if (statusFilter === 'soon') return item.is_placeholder;
  return true;
}

function topicOrDescendantMatches(item, statusFilter) {
  if (shouldShowTopic(item, statusFilter)) return true;
  return (item.subtopics || []).some((child) => topicOrDescendantMatches(child, statusFilter));
}

/** Master Mind Map nodes are titles only (no stub pages yet); every other coming-soon topic has a stub page. */
function soonTopicHasPage(sourceId) {
  return sourceId !== 'mind-map';
}


// Phase 3 item 3.14: series hub leaves become small image tiles showing the
// topic's own art whole (contained, never cropped), with the title beneath.
// The Master Mind Map keeps its title-only nodes (Phase 3 item 3.13).
function hubTilesEnabled(sourceId) {
  return sourceId !== 'mind-map';
}
/** Small display copy for a blurred backdrop (images/thumbs/...), or the original when none exists. */
function backdropThumbUrl(url) {
  const m = /^\/images\/(?:(alice|breakdown|ascension|revelations|special-requests)\/)?([^/]+)\.webp$/i.exec(String(url || ''));
  if (!m) return url;
  return m[1] ? `/images/thumbs/${m[1]}/${m[2]}-320.webp` : `/images/thumbs/${m[2]}-320.webp`;
}
function renderHubTileArt(topic) {
  const img = topic && topic.topic_image;
  const isPh = !img || TopicUtils.isPlaceholderImage(img);
  if (isPh) {
    return `<span class="topic-leaf-tile__media topic-leaf-tile__media--soon" aria-hidden="true">${topicImageComingSoonHtml({ compact: true })}</span>`;
  }
  const src = TopicUtils.encodeAssetPath(img);
  const srcsetAttrs = typeof topicImageSrcsetAttrs === 'function'
    ? topicImageSrcsetAttrs(img, '(max-width: 639px) 44vw, 220px')
    : '';
  // url() inside a custom property resolves against the stylesheet (assets/css/),
  // so make it root-absolute.
  const fullArtUrl = /^(https?:)?\//.test(src) ? src : `/${src.replace(/^\.?\//, '')}`;
  // The blurred backdrop only needs a small copy; the tile <img> keeps its srcset.
  const artUrl = backdropThumbUrl(fullArtUrl);
  return `<span class="topic-leaf-tile__media" aria-hidden="true" style="--tile-art:url('${artUrl}')"><img src="${src}"${srcsetAttrs} alt="" class="topic-leaf-tile__img" loading="lazy" decoding="async"></span>`;
}

function renderTopicLeaf(sourceId, leaf, extraClass = '', staggerIndex = 0, parentSoon = false) {
  if (!shouldShowTopic(leaf, topicsPageState.filters.status)) return '';
  const leafPh = leaf.is_placeholder;
  const tile = hubTilesEnabled(sourceId);
  const leafClasses = `topic-leaf-btn topic-leaf-enter ${extraClass}${tile ? ' topic-leaf-tile' : ''}${leafPh ? ' topic-leaf-btn--soon opacity-50 grayscale-[0.5]' : ''}`.trim();
  // When the parent group is itself coming soon, its header carries the one "Soon" badge;
  // each leaf stays visible (dimmed, titled "Coming soon") with screen-reader text instead of its own pill.
  const leafBadge = leafPh
    ? (parentSoon ? '<span class="sr-only"> (coming soon)</span>' : '<span class="topic-badge topic-badge--inline">Soon</span>')
    : '';
  const topicAttrs = `data-topic-id="${TopicUtils.escapeAttr(leaf.id)}" id="topic-${TopicUtils.escapeAttr(leaf.id)}" style="--leaf-i:${staggerIndex}"`;
  const label = `${tile ? renderHubTileArt(leaf) : ''}<span class="topic-leaf-btn__label">${TopicUtils.escapeHtml(leaf.title)}</span>${leafBadge}`;
  if (leafPh) {
    // Coming-soon topics in a series with stub pages open their own page, which offers next steps.
    if (soonTopicHasPage(sourceId)) {
      return `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, leaf.id, true))}" class="${leafClasses}" ${topicAttrs} title="Coming soon — in preparation">${label}</a>`;
    }
    return `<span class="${leafClasses}" ${topicAttrs} aria-disabled="true" title="Coming soon">${label}</span>`;
  }
  return `
    <a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, leaf.id, leafPh))}" class="${leafClasses}" ${topicAttrs}>
      ${label}
    </a>
  `;
}

function renderSubtopic(sourceId, sub, options = {}) {
  const hasChildren = sub.subtopics && sub.subtopics.length > 0;
  const parentSoon = !!options.parentSoon;
  const spanAttr = options.span ? ' style="grid-column:1 / -1"' : '';

  if (hasChildren) {
    const visibleLeaves = sub.subtopics.filter((leaf) =>
      topicOrDescendantMatches(leaf, topicsPageState.filters.status)
    );
    if (visibleLeaves.length && topicOrDescendantMatches(sub, topicsPageState.filters.status)) {
      const subPh = sub.is_placeholder;
      const subBadge = subPh
        ? (parentSoon ? '<span class="sr-only"> (coming soon)</span>' : '<span class="topic-badge topic-badge--section">Soon</span>')
        : '';
      const sectionId = `section-${sub.id}`;
      const expanded = TopicUtils.isSectionExpanded(sourceId, sectionId, true);

      let leavesHTML = visibleLeaves.map((leaf, i) => {
        if (leaf.subtopics?.length) return renderSubtopic(sourceId, leaf, { span: true, parentSoon: subPh });
        return renderTopicLeaf(sourceId, leaf, '', i, subPh);
      }).join('');
      if (!leavesHTML) return '';

      const topicAttrs = `data-topic-id="${TopicUtils.escapeAttr(sub.id)}" id="topic-${TopicUtils.escapeAttr(sub.id)}"`;
      const disclosureLabel = expanded
        ? `Hide nested topics in ${sub.title}`
        : `Show nested topics in ${sub.title}`;
      const nameInner = `<span class="category-toggle-btn__label flex-1 min-w-0">${TopicUtils.escapeHtml(sub.title)}</span>${subBadge}<span class="topic-control-count flex-shrink-0" aria-hidden="true">${visibleLeaves.length}</span>`;
      const name = subPh
        ? (soonTopicHasPage(sourceId)
          ? `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, sub.id, true))}" class="topic-section-name" title="Coming soon — in preparation">${nameInner}</a>`
          : `<span class="topic-section-name topic-section-name--static">${nameInner}</span>`)
        : `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, sub.id, false))}" class="topic-section-name">${nameInner}</a>`;

      return `
      <div class="topic-section-group"${spanAttr} data-expanded="${expanded ? 'true' : 'false'}" data-section-id="${TopicUtils.escapeAttr(sectionId)}">
        <div class="topic-section-header">
          <div class="topic-section-row category-toggle-btn" ${topicAttrs}>
            <button type="button" class="topic-section-disclosure" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="${TopicUtils.escapeAttr(sectionId)}-children" data-toggle-section aria-label="${TopicUtils.escapeAttr(disclosureLabel)}">
              <span class="chevron" aria-hidden="true">${typeof renderSiteIcon === 'function' ? renderSiteIcon('chevron', 'card-icon-sm') : ''}</span>
            </button>
            ${name}
          </div>
        </div>
        <div id="${sectionId}-children" class="topic-section-children" data-section-children${expanded ? '' : ' style="max-height:0"'}>
          ${leavesHTML}
        </div>
      </div>
    `;
    }
  }

  if (!shouldShowTopic(sub, topicsPageState.filters.status)) return '';
  const subPh = sub.is_placeholder;
  const subBadge = subPh
    ? (parentSoon ? '<span class="sr-only"> (coming soon)</span>' : '<span class="topic-badge topic-badge--section">Soon</span>')
    : '';
  const topicAttrs = `data-topic-id="${TopicUtils.escapeAttr(sub.id)}" id="topic-${TopicUtils.escapeAttr(sub.id)}"`;
  const tile = hubTilesEnabled(sourceId);
  const label = `${tile ? renderHubTileArt(sub) : ''}<span class="category-toggle-btn__label flex-1 min-w-0">${TopicUtils.escapeHtml(sub.title)}</span>${subBadge}`;
  const row = subPh
    ? (soonTopicHasPage(sourceId)
      ? `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, sub.id, true))}" class="category-toggle-btn category-toggle-btn--soon${tile ? ' topic-leaf-tile topic-leaf-tile--row' : ''}" ${topicAttrs} title="Coming soon — in preparation">${label}</a>`
      : `<div class="category-toggle-btn category-toggle-btn--static${tile ? ' topic-leaf-tile topic-leaf-tile--row' : ''}" aria-disabled="true" title="Coming soon">${label}</div>`)

    : `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, sub.id, false))}" class="category-toggle-btn${tile ? ' topic-leaf-tile topic-leaf-tile--row' : ''}" ${topicAttrs}>${label}</a>`;
  return `
    <div class="topic-section-group"${spanAttr}${subPh ? ` ${topicAttrs}` : ''}>
      <div class="topic-section-header">${row}</div>
    </div>
  `;
}

function renderMainRootBlock(sourceId, root) {
  if (!root || !shouldShowTopic(root, topicsPageState.filters.status)) return '';
  const isPh = !!root.is_placeholder;
  const topicAttrs = `data-topic-id="${TopicUtils.escapeAttr(root.id)}" id="topic-${TopicUtils.escapeAttr(root.id)}"`;
  const cardInner = `
        <div class="topic-main-root-media">
          ${renderTopicImage(root.topic_image, `${root.title} visual`, { loading: 'eager', isPlaceholder: isPh, sizes: TOPIC_MAIN_ROOT_SIZES })}
          <span class="topic-main-root-media-fade" aria-hidden="true"></span>
        </div>
        <div class="topic-main-root-content">
          <div class="topic-main-root-badges">
            <div class="topic-main-root-badge">${isPh ? 'Coming soon' : 'Essence · Start here'}</div>
            ${!isPh && root.video_language_count
              ? `<div class="topic-main-root-lang-chip" aria-label="Videos available in ${TopicUtils.escapeAttr(String(root.video_language_count))} languages">Videos in ${TopicUtils.escapeHtml(String(root.video_language_count))} languages</div>`
              : ''}
          </div>
          <h3 class="topic-main-root-title">${TopicUtils.escapeHtml(root.title)}</h3>
          <p class="topic-main-root-desc">${TopicUtils.escapeHtml(root.description || '')}</p>
          <div class="topic-main-root-footer">
            <span class="topic-main-root-explore">
              ${isPh ? 'Coming soon' : 'Start with the Essence <span aria-hidden="true">→</span>'}
            </span>
          </div>
        </div>`;

  const card = isPh
    ? `<div class="topic-main-root-card topic-main-root-card--soon" ${topicAttrs} aria-disabled="true">${cardInner}</div>`
    : `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, root.id, false))}"
         class="topic-main-root-card group" ${topicAttrs}>${cardInner}</a>`;

  return `
    <div class="topic-main-root-block" data-category-id="${root.id}">
      <p class="topic-main-root-eyebrow">Root transmission</p>
      ${card}
    </div>
  `;
}

const TREE_MOBILE_QUERY = '(max-width: 767px)';

function categoryStateKey(categoryId) {
  return `cat-${categoryId}`;
}

/** Series whose limbs start collapsed on every screen size (big title-only maps read as a tree, not a wall). */
const TREE_COLLAPSED_SERIES = new Set(['mind-map']);

function defaultCategoryExpanded(sourceId) {
  if (TREE_COLLAPSED_SERIES.has(sourceId)) return false;
  const mobile = typeof window.matchMedia === 'function' && window.matchMedia(TREE_MOBILE_QUERY).matches;
  return !mobile;
}

function renderCategoryBlock(sourceId, category) {
  const isPh = category.is_placeholder;
  if (!shouldShowTopic(category, topicsPageState.filters.status) && topicsPageState.filters.status !== 'all') {
    const hasVisibleChildren = category.subtopics?.some((sub) =>
      topicOrDescendantMatches(sub, topicsPageState.filters.status)
    );
    if (!hasVisibleChildren) return '';
  }

  const subCount = category.subtopics ? category.subtopics.length : 0;
  const rootClasses = `topic-root-card group mb-6${isPh ? ' topic-root-card--soon' : ''}`;
  const placeholderBadge = isPh ? '<div class="topic-badge topic-badge--corner">Soon</div>' : '';
  const topicAttrs = `data-topic-id="${TopicUtils.escapeAttr(category.id)}" id="topic-${TopicUtils.escapeAttr(category.id)}"`;

  let subsHTML = '';
  if (category.subtopics?.length) {
    subsHTML = category.subtopics.map(sub => renderSubtopic(sourceId, sub, { parentSoon: !!isPh })).join('');
    if (subsHTML) {
      subsHTML = `<div class="topic-section-subs">${subsHTML}</div>`;
    }
  }

  const showRoot = shouldShowTopic(category, topicsPageState.filters.status) || topicsPageState.filters.status === 'all';
  if (!showRoot && !subsHTML) return '';

  const stateKey = categoryStateKey(category.id);
  const singleCategory = topicsPageState.filters.category === category.id;
  const expanded = singleCategory || TopicUtils.isSectionExpanded(sourceId, stateKey, defaultCategoryExpanded(sourceId));
  const bodyId = `category-${category.id}-body`;
  const disclosureLabel = `${expanded ? 'Hide' : 'Show'} topics in ${category.title}`;

  const rootInner = `
          <div class="topic-root-media">
            ${renderTopicImage(category.topic_image, `${category.title} visual`, { isPlaceholder: isPh, compact: true, sizes: TOPIC_THUMB_SIZES })}
            <span class="topic-root-media-fade" aria-hidden="true"></span>
          </div>
          <div class="topic-root-content">
            <h3 class="topic-category-title">${TopicUtils.escapeHtml(category.title)}</h3>
            ${sourceId === 'special-requests' && subCount === 0 ? '' : `<span class="topic-category-count">${subCount} ${subCount === 1 ? 'topic' : 'topics'}${isPh ? '<span class="topic-category-count__soon"> · coming soon</span>' : ''}</span>`}
            <p class="topic-category-desc">${TopicUtils.escapeHtml(category.description || '')}</p>
            <div class="topic-root-footer">
              <span class="explore-badge ${isPh ? 'explore-badge--soon' : ''}">
                ${isPh ? 'Coming soon' : 'Explore category <span aria-hidden="true">→</span>'}
              </span>
            </div>
          </div>
          ${placeholderBadge}`;

  const rootCard = isPh
    ? `<div class="${rootClasses}" ${topicAttrs} aria-disabled="true">${rootInner}</div>`
    : `<a href="${TopicUtils.escapeAttr(TopicUtils.topicHref(sourceId, category.id, false))}"
           class="${rootClasses}" ${topicAttrs}>${rootInner}</a>`;

  const disclosure = `
      <button type="button" class="topic-category-disclosure" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="${TopicUtils.escapeAttr(bodyId)}" data-toggle-category aria-label="${TopicUtils.escapeAttr(disclosureLabel)}">
        <span class="chevron" aria-hidden="true">${typeof renderSiteIcon === 'function' ? renderSiteIcon('chevron', 'card-icon-sm') : ''}</span>
      </button>`;

  return `
    <div class="mb-12 relative topic-category-block${expanded ? '' : ' is-collapsed'}" data-category-id="${TopicUtils.escapeAttr(category.id)}" data-category-state="${TopicUtils.escapeAttr(stateKey)}" data-expanded="${expanded ? 'true' : 'false'}">
      <div class="topic-category-head">
        ${showRoot ? rootCard : `<span class="topic-category-title topic-category-title--bare">${TopicUtils.escapeHtml(category.title)}</span>`}
        ${disclosure}
      </div>
      <div id="${TopicUtils.escapeAttr(bodyId)}" class="topic-category-body" data-category-body${expanded ? '' : ' hidden'}>
        ${subsHTML}
      </div>
    </div>
  `;
}

function renderTopicsSearchResults() {
  const { data, sourceId, filters } = topicsPageState;
  const container = document.getElementById('topics-list');
  if (!container || !data) return;

  const flat = TopicUtils.flattenTopicTree(data.topics, {
    sourceId,
    sourceTitle: data.title
  });

  let matches = flat.filter(entry => TopicUtils.matchesSearch(entry, filters.search));
  matches = TopicUtils.filterEntriesByStatus(matches, filters.status);

  if (!matches.length) {
    container.innerHTML = RenderUtils.renderDiscoveryEmpty({
      title: 'No topics found',
      message: 'Try another keyword, switch status to All, or clear search to browse categories.',
      icon: 'search',
      actions: [
        { label: 'Clear search & filters', primary: true, attrs: 'data-topics-clear-filters' },
        { label: 'Back to Codex', href: 'codex.html' }
      ]
    });
    container.querySelector('[data-topics-clear-filters]')?.addEventListener('click', () => {
      topicsPageState.filters.search = '';
      topicsPageState.filters.status = 'all';
      topicsPageState.filters.category = 'all';
      renderFilterControls();
      renderTopicsList();
      syncTopicsUrlFromState();
      document.getElementById('topics-search-input')?.focus();
    });
    return;
  }

  container.innerHTML = `
    <div class="codex-topic-results-grid">
      ${matches.map(entry => TopicUtils.renderTopicSearchCard(entry, {
        pathLabel: entry.pathTitles.length > 1
          ? entry.pathTitles.slice(0, -1).join(' › ')
          : data.title
      })).join('')}
    </div>
  `;
}

function setupCollapsibleSections(container) {
  if (!container) return;
  const sourceId = topicsPageState.sourceId;
  const openTokens = new WeakMap();

  function directChildren(group) {
    return group.querySelector(':scope > [data-section-children]');
  }

  function releaseOpenLock(children) {
    const token = {};
    openTokens.set(children, token);
    const finish = (event) => {
      if (event && (event.target !== children || event.propertyName !== 'max-height')) return;
      if (openTokens.get(children) !== token) {
        children.removeEventListener('transitionend', finish);
        return;
      }
      openTokens.delete(children);
      children.removeEventListener('transitionend', finish);
      if (children.closest('.topic-section-group')?.dataset.expanded === 'true') {
        children.style.maxHeight = 'none';
      }
    };
    children.addEventListener('transitionend', finish);
    window.setTimeout(finish, 500);
  }

  function syncAncestorHeights(children) {
    let ancestor = children.parentElement?.closest('[data-section-children]') || null;
    while (ancestor) {
      const group = ancestor.closest('.topic-section-group');
      const maxHeight = ancestor.style.maxHeight;
      const locked = maxHeight && maxHeight !== 'none' && maxHeight !== '0' && maxHeight !== '0px';
      if (group?.dataset.expanded === 'true' && locked) {
        ancestor.style.maxHeight = 'none';
        const height = ancestor.scrollHeight;
        ancestor.style.maxHeight = `${height}px`;
        releaseOpenLock(ancestor);
      }
      ancestor = ancestor.parentElement?.closest('[data-section-children]') || null;
    }
  }

  function expandChildren(children) {
    // A collapsed grid reports a short scrollHeight, which clips the bottom rows on reopen.
    children.style.maxHeight = 'none';
    const height = children.scrollHeight;
    children.style.maxHeight = '0px';
    void children.offsetHeight;
    children.style.maxHeight = `${height}px`;
    releaseOpenLock(children);
    syncAncestorHeights(children);
  }

  container.querySelectorAll('[data-toggle-section]').forEach(btn => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const group = btn.closest('.topic-section-group');
      if (!group) return;
      const expanded = group.dataset.expanded !== 'true';
      const children = directChildren(group);
      if (children && !expanded) {
        openTokens.delete(children);
        if (!children.style.maxHeight || children.style.maxHeight === 'none') {
          children.style.maxHeight = `${children.scrollHeight}px`;
        }
        void children.offsetHeight;
      }
      group.dataset.expanded = expanded ? 'true' : 'false';
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      const title = group.querySelector('.category-toggle-btn__label')?.textContent?.trim() || 'section';
      btn.setAttribute('aria-label', expanded ? `Hide nested topics in ${title}` : `Show nested topics in ${title}`);
      if (children && expanded) {
        expandChildren(children);
      } else if (children) {
        children.style.maxHeight = '0px';
        syncAncestorHeights(children);
      }
      const sectionId = group.dataset.sectionId;
      if (sectionId) {
        TopicUtils.setSectionExpanded(sourceId, sectionId, expanded);
      }
    });
  });
}



function renderMainRootSection() {
  const { data, sourceId, filters } = topicsPageState;
  const section = document.getElementById('topics-main-root-section');
  if (!section || !data) return;

  const mainRoots = data.topics.filter(t => t.is_main_root);
  const showSection = filters.category === 'all' && !TopicUtils.normalizeSearch(filters.search) && mainRoots.length > 0;

  if (!showSection) {
    section.innerHTML = '';
    section.hidden = true;
    return;
  }

  const visibleRoots = mainRoots.filter(root => shouldShowTopic(root, filters.status));
  if (!visibleRoots.length) {
    section.innerHTML = '';
    section.hidden = true;
    return;
  }

  section.hidden = false;
  section.innerHTML = `
    <div class="topics-main-root-section" data-source="${TopicUtils.escapeAttr(sourceId)}">
      <div class="topics-main-root-header">
        <h2 class="topics-main-root-heading">Where to Begin</h2>
        <p class="topics-main-root-subheading">${sourceId === 'mind-map'
          ? 'The Essence of the Transmission is coming soon. Until then, open any limb below, or <a href="codex.html" class="text-link">read the ready topics in the Codex <span aria-hidden="true">→</span></a>.'
          : 'Start with the Essence of the Series — a complete overview before exploring each category below.'}</p>
      </div>
      ${visibleRoots.map(root => renderMainRootBlock(sourceId, root)).join('')}
    </div>
    <div class="topics-section-divider" aria-hidden="true">
      <span class="topics-section-divider__line"></span>
      <span class="topics-section-divider__label">Explore by category</span>
      <span class="topics-section-divider__line"></span>
    </div>
  `;
  setupTopicImageFallbacks(section);
}

/* Series hubs: portrait covers use a horizontal tile (class added to the pre-rendered
   page by scripts/lib/topics-page-renderer.js). topics.js repaints the tree, so carry
   the class over by topic id, and classify any other tile from its loaded image. */
const portraitTileIds = new Set();
function portraitTileKey(tile) {
  const img = tile.querySelector('.topic-leaf-tile__img');
  return tile.getAttribute('data-topic-id') || (img && img.getAttribute('src')) || '';
}
function markPortraitTiles(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('.topic-leaf-tile').forEach((tile) => {
    const key = portraitTileKey(tile);
    if (tile.classList.contains('topic-leaf-tile--portrait')) {
      if (key) portraitTileIds.add(key);
      return;
    }
    if (key && portraitTileIds.has(key)) {
      tile.classList.add('topic-leaf-tile--portrait');
      return;
    }
    const img = tile.querySelector('.topic-leaf-tile__img');
    if (!img) return;
    const check = () => {
      if (img.naturalWidth && img.naturalHeight && img.naturalWidth / img.naturalHeight < 0.95) {
        tile.classList.add('topic-leaf-tile--portrait');
        if (key) portraitTileIds.add(key);
      }
    };
    if (img.complete && img.naturalWidth) check();
    else img.addEventListener('load', check, { once: true });
  });
}

function renderTopicsList() {
  const { data, sourceId, filters } = topicsPageState;
  const container = document.getElementById('topics-list');
  if (!container || !data) return;
  markPortraitTiles(container);

  renderMainRootSection();

  if (TopicUtils.normalizeSearch(filters.search)) {
    renderTopicsSearchResults();
    markPortraitTiles(container);
    return;
  }

  let categories = data.topics.filter(t => !t.is_main_root);
  if (filters.category !== 'all') {
    categories = categories.filter(c => c.id === filters.category);
  }

  const html = categories.map((cat) => renderCategoryBlock(sourceId, cat)).join('');
  if (!html.trim()) {
    const seriesEmpty = !(data.topics || []).length;
    container.innerHTML = RenderUtils.renderDiscoveryEmpty({
      title: seriesEmpty ? 'Topics on the way' : 'No topics in this view',
      message: seriesEmpty
        ? 'Studies in this series will appear here as their own categories.'
        : 'This category or status filter has nothing to show. Reset filters to explore the full transmission.',
      icon: 'archive',
      actions: seriesEmpty
        ? [{ label: 'Back to Codex', href: 'codex.html', primary: true }]
        : [
            { label: 'Show all topics', primary: true, attrs: 'data-topics-clear-filters' },
            { label: 'Back to Codex', href: 'codex.html' }
          ]
    });
    container.querySelector('[data-topics-clear-filters]')?.addEventListener('click', () => {
      topicsPageState.filters.search = '';
      topicsPageState.filters.status = 'all';
      topicsPageState.filters.category = 'all';
      renderFilterControls();
      renderTopicsList();
      syncTopicsUrlFromState();
    });
  } else {
    container.innerHTML = html;
    setupCollapsibleSections(container);
    setupCategoryDisclosures(container);
    setupTopicImageFallbacks(container);
  }
  markPortraitTiles(container);
  renderTreeToggleAll();
}

/* ---- Category-level disclosure (items 16–19) ---- */

function loadDeferredImages(scope) {
  scope.querySelectorAll('img[data-deferred-src]').forEach((img) => {
    img.setAttribute('src', img.getAttribute('data-deferred-src'));
    img.removeAttribute('data-deferred-src');
  });
}

function setCategoryExpanded(block, expanded, { persist = true } = {}) {
  if (!block) return;
  const btn = block.querySelector(':scope > .topic-category-head > [data-toggle-category]');
  const body = block.querySelector(':scope > [data-category-body]');
  block.dataset.expanded = expanded ? 'true' : 'false';
  block.classList.toggle('is-collapsed', !expanded);
  if (body) body.hidden = !expanded;
  if (expanded) loadDeferredImages(block);
  if (btn) {
    const title = block.querySelector('.topic-category-title')?.textContent?.trim() || 'category';
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.setAttribute('aria-label', `${expanded ? 'Hide' : 'Show'} topics in ${title}`);
  }
  if (persist && block.dataset.categoryState) {
    TopicUtils.setSectionExpanded(topicsPageState.sourceId, block.dataset.categoryState, expanded);
  }
}

function setSectionGroupExpanded(group, expanded, { persist = true } = {}) {
  if (!group) return;
  const btn = group.querySelector(':scope > .topic-section-header [data-toggle-section]');
  const children = group.querySelector(':scope > [data-section-children]');
  group.dataset.expanded = expanded ? 'true' : 'false';
  if (children) children.style.maxHeight = expanded ? 'none' : '0px';
  if (btn) {
    const title = group.querySelector('.category-toggle-btn__label')?.textContent?.trim() || 'section';
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.setAttribute('aria-label', expanded ? `Hide nested topics in ${title}` : `Show nested topics in ${title}`);
  }
  if (persist && group.dataset.sectionId) {
    TopicUtils.setSectionExpanded(topicsPageState.sourceId, group.dataset.sectionId, expanded);
  }
}

function setupCategoryDisclosures(container) {
  container.querySelectorAll('[data-toggle-category]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const block = btn.closest('.topic-category-block');
      setCategoryExpanded(block, block?.dataset.expanded !== 'true');
      renderTreeToggleAll();
    });
  });
}

function collapsibleTreeItems() {
  const list = document.getElementById('topics-list');
  if (!list) return [];
  return [
    ...list.querySelectorAll('.topic-category-block[data-category-state]'),
    ...list.querySelectorAll('.topic-section-group[data-section-id]')
  ];
}

function renderTreeToggleAll(announce) {
  const slot = document.getElementById('topics-tree-toggle-slot');
  if (!slot) return;
  const items = collapsibleTreeItems();
  if (items.length < 6) {
    slot.hidden = true;
    slot.querySelector('[data-tree-toggle-all]')?.remove();
    return;
  }
  slot.hidden = false;
  // Count an item as open only when it is actually visible (no collapsed ancestor)
  const isEffectivelyOpen = (el) => {
    if (el.dataset.expanded !== 'true') return false;
    let up = el.parentElement?.closest('.topic-section-group, .topic-category-block');
    while (up) {
      if (up.dataset.expanded === 'false') return false;
      up = up.parentElement?.closest('.topic-section-group, .topic-category-block');
    }
    return true;
  };
  const openCount = items.filter(isEffectivelyOpen).length;
  // Majority open -> offer Collapse all; otherwise Expand all
  const mode = openCount > items.length / 2 ? 'collapse' : 'expand';
  let btn = slot.querySelector('[data-tree-toggle-all]');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'topic-control-btn topics-tree-toggle';
    btn.setAttribute('data-tree-toggle-all', '');
    btn.setAttribute('aria-controls', 'topics-list');
    btn.addEventListener('click', () => {
      const expand = btn.dataset.mode === 'expand';
      collapsibleTreeItems().forEach((el) => {
        if (el.classList.contains('topic-category-block')) setCategoryExpanded(el, expand);
        else setSectionGroupExpanded(el, expand);
      });
      renderTreeToggleAll(expand ? 'All topics expanded' : 'All topics collapsed');
    });
    slot.insertBefore(btn, slot.firstChild);
  }
  btn.dataset.mode = mode;
  btn.textContent = mode === 'expand' ? 'Expand all' : 'Collapse all';
  const live = slot.querySelector('[data-tree-toggle-live]');
  if (live && announce) {
    live.textContent = '';
    window.setTimeout(() => { live.textContent = announce; }, 30);
  }
}

/** Scroll below the sticky navbar, restore the hash in the URL, and focus the target. */
function scrollTreeTargetIntoView(targetId) {
  try {
    history.replaceState(history.state, '', `${location.pathname}${location.search}#${targetId}`);
  } catch { /* ignore */ }
  window.setTimeout(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const nav = document.querySelector('.navbar');
    const offset = (nav ? nav.getBoundingClientRect().bottom : 80) + 16;
    const top = target.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    // Re-align once late images/animations above the target have settled
    window.setTimeout(() => {
      const drift = target.getBoundingClientRect().top - offset;
      if (Math.abs(drift) > 2) window.scrollBy({ top: drift, behavior: 'auto' });
    }, 450);
    if (!target.matches('a, button, [tabindex]')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, 80);
}

/** Open every collapsed ancestor of a deep-link target (ignores saved collapsed state; does not persist). */
function openTreeAncestors(targetId) {
  if (!targetId) return null;
  const target = document.getElementById(targetId);
  if (!target) return null;
  let node = target;
  while (node) {
    const group = node.parentElement?.closest('.topic-section-group');
    const block = node.parentElement?.closest('.topic-category-block');
    const next = group && (!block || block.contains(group)) ? group : block;
    if (!next) break;
    if (next.dataset.expanded !== 'true') {
      if (next.classList.contains('topic-category-block')) setCategoryExpanded(next, true, { persist: false });
      else setSectionGroupExpanded(next, true, { persist: false });
    }
    node = next;
  }
  renderTreeToggleAll();
  return target;
}

function renderFilterControls() {
  const { data, filters, stats } = topicsPageState;
  const controls = document.getElementById('topics-controls');
  if (!controls || !data) return;

  const prevInput = controls.querySelector('#topics-search-input');
  const shouldRefocusSearch = document.activeElement === prevInput;
  const selectionStart = prevInput?.selectionStart ?? null;
  const selectionEnd = prevInput?.selectionEnd ?? null;

  const soonCount = Math.max(0, stats.total - stats.live);
  const categoryTabs = [
    { id: 'all', label: 'All Categories' },
    ...data.topics.filter(c => !c.is_main_root).map(c => ({ id: c.id, label: c.title }))
  ];

  const statusButtons = ['all', 'ready', 'soon'].map(f => {
    const label = f === 'all' ? 'All' : f === 'ready' ? 'Ready' : 'Soon';
    const count = f === 'all' ? stats.total : f === 'ready' ? stats.live : soonCount;
    return `
      <button type="button" data-filter-status="${f}" class="topic-control-btn ${filters.status === f ? 'active' : ''}">
        ${label}<span class="topic-control-count">${count}</span>
      </button>
    `;
  }).join('');

  const categoryButtons = categoryTabs.map(tab => `
    <button type="button" data-filter-category="${TopicUtils.escapeAttr(tab.id)}" class="topic-control-btn topic-control-btn-sm ${filters.category === tab.id ? 'active' : ''}">
      ${TopicUtils.escapeHtml(tab.id === 'all' ? 'All' : tab.label)}
    </button>
  `).join('');

  controls.innerHTML = `
    <div class="topics-filter-sticky-wrap">
      <div class="topics-filter-panel archive-toolbar codex-hub-panel">
        <div class="codex-search-row">
          <label class="codex-search-field" for="topics-search-input">
            <span class="codex-search-icon" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>
            <input
              id="topics-search-input"
              type="search"
              class="codex-search-input"
              placeholder="Search this transmission…"
              value="${TopicUtils.escapeAttr(filters.search)}"
              autocomplete="off"
              spellcheck="false"
            >
          </label>
        </div>
        <div class="topics-filter-toolbar">
          <div class="topics-filter-section topics-filter-section--status archive-filter-row">
            <span class="topics-filter-label">Status</span>
            <div class="topics-filter-btn-group">${statusButtons}</div>
          </div>
          <div class="topics-filter-section topics-filter-section--category archive-filter-row ${TopicUtils.normalizeSearch(filters.search) ? 'is-disabled' : ''}">
            <span class="topics-filter-label">Category</span>
            <div class="topics-filter-btn-group">${categoryButtons}</div>
          </div>
          <div id="topics-tree-toggle-slot" class="topics-tree-toggle-slot" hidden>
            <span class="sr-only" aria-live="polite" data-tree-toggle-live></span>
          </div>
        </div>
      </div>
    </div>
  `;

  const searchInput = controls.querySelector('#topics-search-input');
  searchInput?.addEventListener('input', (event) => {
    topicsPageState.filters.search = event.target.value;
    debouncedRenderTopicsList();
  });

  controls.querySelectorAll('[data-filter-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      topicsPageState.filters.status = btn.dataset.filterStatus;
      renderFilterControls();
      renderTopicsList();
      syncTopicsUrlFromState();
    });
  });

  controls.querySelectorAll('[data-filter-category]').forEach(btn => {
    btn.addEventListener('click', () => {
      topicsPageState.filters.category = btn.dataset.filterCategory;
      renderFilterControls();
      renderTopicsList();
      syncTopicsUrlFromState();
    });
  });

  if (shouldRefocusSearch && searchInput) {
    searchInput.focus();
    if (selectionStart != null && selectionEnd != null) {
      searchInput.setSelectionRange(selectionStart, selectionEnd);
    }
  }
}

function renderSourceHeader(data, sourceId, stats) {
  const breadcrumbs = TopicUtils.renderSourceBreadcrumbs({ sourceTitle: data.title });
  const live = stats.live || 0;
  const total = stats.total || 0;
  const soon = Math.max(0, total - live);
  const readyPct = total ? Math.round((live / total) * 100) : 0;
  const statusMeta = typeof RenderUtils.sourceStatusMeta === 'function'
    ? RenderUtils.sourceStatusMeta(live, total, soon)
    : `${live} of ${total} ready`;
  const seriesLabel = typeof RenderUtils.sourcePlainLabel === 'function'
    ? RenderUtils.sourcePlainLabel(sourceId)
    : 'Transmission archive';
  // Text-free card art for the hero (same as Codex cards); keep data.image for other uses
  const heroImage = (typeof RenderUtils.sourceCardImage === 'function'
    ? RenderUtils.sourceCardImage({ id: sourceId, image: data.image })
    : data.image) || data.image || '';
  const descHtml = (data.description || '')
    .split('\n\n')
    .filter(Boolean)
    .map((p) => `<p>${TopicUtils.escapeHtml(p)}</p>`)
    .join('');
  const pdfBtn = data.pdf_url
    ? `<a href="${TopicUtils.escapeAttr(data.pdf_url)}" target="_blank" rel="noopener noreferrer" class="btn-secondary source-hero-pdf">
         ${typeof renderSiteIcon === 'function' ? renderSiteIcon('file', 'card-icon-sm') : ''}
         View original PDF
       </a>`
    : '';
  // Series with published books (books.html anchors). Only these get a book button.
  const bookAnchors = { ascension: 'ascension', revelations: 'revelations' };
  const bookAnchor = bookAnchors[sourceId];
  const bookBtn = bookAnchor
    ? `<a href="books.html#${bookAnchor}" class="btn-secondary source-hero-book">
         ${typeof renderSiteIcon === 'function' ? renderSiteIcon('book', 'card-icon-sm') : ''}
         Get the Book — Free
       </a>`
    : '';
  let seriesLink = '';
  if (data.source_url) {
    const label = data.source_url_label || 'Read the source documents →';
    const extra = /^https?:\/\//i.test(data.source_url) ? ' target="_blank" rel="noopener noreferrer"' : '';
    seriesLink = `<a href="${TopicUtils.escapeAttr(data.source_url)}"${extra} class="text-link">${TopicUtils.escapeHtml(label)}</a>`;
  } else if (sourceId === 'breakdown') {
    seriesLink = `<a href="mega-breakdown.html" class="text-link">Watch the original 13-part series →</a>`;
  } else if (sourceId === 'ascension') {
    seriesLink = `<a href="source.html#long-awaited-ascension-process" class="text-link">Watch the original transmission →</a>`;
  }
  const playlistLink = data.playlist_url
    ? `<a href="${TopicUtils.escapeAttr(data.playlist_url)}" target="_blank" rel="noopener noreferrer" class="text-link">${TopicUtils.escapeHtml(data.playlist_label || 'Watch the full playlist on Rumble →')}</a>`
    : '';

  document.getElementById('source-header').innerHTML = `
    ${breadcrumbs}
    <article class="source-hero static-card" aria-labelledby="source-hero-title" style="background-color:#0F0A1F;min-height:12rem">
      <div class="source-hero-grid">
        <div class="source-hero-copy">
          <p class="source-hero-eyebrow">${TopicUtils.escapeHtml(seriesLabel)}</p>
          <h1 id="source-hero-title" class="source-hero-title">${TopicUtils.escapeHtml(data.title)}</h1>
          ${data.subtitle ? `<p class="source-hero-deck">${TopicUtils.escapeHtml(data.subtitle)}</p>` : ''}
          <p class="source-hero-meta">${TopicUtils.escapeHtml(statusMeta)}</p>
          <div class="source-hero-progress" aria-hidden="true">
            <div class="source-hero-progress__fill" style="width:${readyPct}%"></div>
          </div>
          <div class="source-hero-desc">${descHtml}</div>
          <div class="source-hero-actions">
            <a href="#explore-topics" class="btn-primary source-hero-jump">Jump to topics <span aria-hidden="true">↓</span></a>
            ${bookBtn}
            ${pdfBtn}
            ${seriesLink}
            ${playlistLink}
            <a href="codex.html" class="text-link source-hero-back">← Back to Codex</a>
          </div>
        </div>
        <div class="source-hero-media" style="background-color:#0F0A1F;min-height:12rem">
          ${seriesHeroArtHtml(sourceId, heroImage, { alt: data.title, eager: true })}
          <span class="source-hero-media-fade" aria-hidden="true"></span>
        </div>
      </div>
    </article>
  `;

  if (typeof RenderUtils.setupImageFallbacks === 'function') {
    RenderUtils.setupImageFallbacks(document.getElementById('source-header'), 'img[data-img-fallback]');
  }
}

function getTopicsNavExtraState() {
  return {
    page: 'topics',
    sourceId: topicsPageState.sourceId,
    filters: { ...topicsPageState.filters }
  };
}

function applyPendingTopicsFilters() {
  const pending = TopicUtils.peekNavReturnState();
  if (!pending || pending.page !== 'topics') return false;
  if (pending.sourceId && pending.sourceId !== topicsPageState.sourceId) return false;
  if (!pending.filters || typeof pending.filters !== 'object') return false;

  const next = { ...topicsPageState.filters };
  if (pending.filters.status) next.status = pending.filters.status;
  if (pending.filters.category) next.category = pending.filters.category;
  if (typeof pending.filters.search === 'string') next.search = pending.filters.search;
  topicsPageState.filters = next;
  return true;
}

function finishTopicsScrollRestore() {
  const pending = TopicUtils.peekNavReturnState();
  if (pending?.topicId) openTreeAncestors(`topic-${pending.topicId}`);
  return TopicUtils.applyNavReturnAfterRender({
    page: 'topics',
    sourceId: topicsPageState.sourceId,
    delay: 60
  });
}

let topicsPendingHash = null;

async function loadSourceShelf(sourceId) {
  try {
    const topicData = await TopicUtils.fetchSourceIndex(sourceId);
    const lightTopics = TopicUtils.normalizeTopicsFromIndex(topicData.topics || []);
    const stats = TopicUtils.countTopicStats(lightTopics);
    return {
      id: sourceId,
      title: topicData.title,
      subtitle: topicData.subtitle || '',
      description: topicData.description || '',
      image: topicData.image || '',
      stats
    };
  } catch (error) {
    console.error(`Failed to load topics for ${sourceId}:`, error);
    return {
      id: sourceId,
      title: `${sourceId.charAt(0).toUpperCase()}${sourceId.slice(1)} Transmission`,
      subtitle: '',
      description: '',
      image: '',
      stats: { live: 0, total: 0 }
    };
  }
}

function getSoonCount(stats) {
  return Math.max(0, (stats?.total || 0) - (stats?.live || 0));
}

function paintSourceHeroShell(sourceId) {
  const headerEl = document.getElementById('source-header');
  if (!headerEl || !sourceId) return;

  const image = typeof RenderUtils.sourceCardImage === 'function'
    ? RenderUtils.sourceCardImage({ id: sourceId })
    : '';
  const label = typeof RenderUtils.sourcePlainLabel === 'function'
    ? RenderUtils.sourcePlainLabel(sourceId)
    : '';

  headerEl.setAttribute('aria-busy', 'true');
  headerEl.innerHTML = `
    <article class="source-hero" aria-busy="true" style="background-color:#0F0A1F">
      <div class="source-hero-grid">
        <div class="source-hero-copy">
          ${label ? `<p class="source-hero-eyebrow">${TopicUtils.escapeHtml(label)}</p>` : ''}
          <h1 id="source-hero-title" class="source-hero-title"></h1>
        </div>
        <div class="source-hero-media" style="background-color:#0F0A1F">
          ${seriesHeroArtHtml(sourceId, image)}
          <span class="source-hero-media-fade" aria-hidden="true"></span>
        </div>
      </div>
    </article>
  `;
}

async function renderTransmissionChooser(ids) {
  const headerEl = document.getElementById('source-header');
  const container = document.getElementById('topics-container');
  const exploreEl = document.getElementById('explore-topics');
  const sourceIds = Array.isArray(ids) ? ids.filter(Boolean) : [];

  topicsPageState.sourceId = '';
  document.title = 'Choose a series | 21st Memory';

  if (exploreEl) exploreEl.hidden = true;

  // topics.html ships this header and the series cards pre-rendered
  // (scripts/build-browse-cards.js), so the first paint already has the h1 and
  // the LCP image. Only paint them here when they are missing.
  const prerendered = !!(container && container.querySelector('.source-card'));

  if (headerEl && !headerEl.querySelector('h1')) {
    headerEl.innerHTML = `
      <header class="page-hero page-hero--interior max-w-3xl mx-auto text-center">
        <h1 class="page-hero-title page-hero-title--hub font-semibold tracking-tighter leading-none mb-4">Choose a series</h1>
        <p class="page-hero-lead max-w-xl mx-auto text-base md:text-lg text-mem-muted font-normal mb-3">Each Codex shelf is one source series. Open one to browse its topics.</p>
        <p class="mb-0"><a href="codex.html" class="text-link">← Back to Codex</a></p>
      </header>
    `;
  }
  if (headerEl) headerEl.setAttribute('aria-busy', 'false');

  if (!container) return;
  container.className = 'grid md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch min-h-[400px]';
  if (!prerendered) {
    container.setAttribute('aria-busy', 'true');
    container.innerHTML = sourceIds.map(() => (
      `<div class="skeleton skeleton-source-card" aria-hidden="true" style="background-color:#0F0A1F"><div class="skeleton skeleton-block" style="height:10rem"></div><div class="skeleton skeleton-bar" style="width:70%"></div><div class="skeleton skeleton-bar" style="width:90%"></div></div>`
    )).join('');
  }

  const shelves = await Promise.all(sourceIds.map(loadSourceShelf));
  container.innerHTML = '<h2 class="sr-only">Series</h2>';
  shelves.forEach((source, index) => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = RenderUtils.renderSourceCard(
      source,
      { soonCount: getSoonCount(source.stats), eager: index === 0 }
    );
    if (wrapper.firstElementChild) container.appendChild(wrapper.firstElementChild);
  });
  RenderUtils.setupImageFallbacks(container, 'img[data-img-fallback], .source-card-img');
  container.setAttribute('aria-busy', 'false');
}

async function loadSourceViewer() {
  const urlParams = new URLSearchParams(window.location.search);
  // Static series pages (series-{id}.html) carry the id on <html>; topics.html still accepts ?source=
  const rawSource = document.documentElement.getAttribute('data-series-id') || urlParams.get('source');
  const container = document.getElementById('topics-container');
  const headerEl = document.getElementById('source-header');
  let indexPromise = null;

  if (rawSource) {
    // Series pages ship the full header pre-rendered (scripts/prerender-static.js).
    // Keep it on screen until the data arrives instead of swapping in the short shell.
    if (!(headerEl && headerEl.querySelector('.source-hero-desc, .breadcrumb'))) {
      paintSourceHeroShell(rawSource);
    }
    indexPromise = TopicUtils.fetchSourceIndex(rawSource);
  }
  // Remember portrait tiles from the pre-rendered tree before it is replaced.
  markPortraitTiles(container);
  if (container && !container.querySelector('.skeleton, #topics-controls, .source-card')) {
    container.setAttribute('aria-busy', 'true');
    container.innerHTML = TopicUtils.skeleton('topics-list');
  }

  try {
    const resolved = await TopicUtils.resolveSourceId(rawSource);
    if (!resolved.ok) {
      if (indexPromise) indexPromise.catch(() => {});
      if (resolved.reason === 'missing') {
        await renderTransmissionChooser(resolved.ids);
        return;
      }
      const errorHtml = TopicUtils.renderSourceError(resolved);
      if (headerEl) {
        headerEl.setAttribute('aria-busy', 'false');
        headerEl.innerHTML = errorHtml;
      }
      if (container) {
        container.setAttribute('aria-busy', 'false');
        container.innerHTML = '';
      }
      document.title = 'Transmission not found | 21st Memory';
      return;
    }

    const sourceId = resolved.sourceId;
    topicsPageState.sourceId = sourceId;

    const fullData = indexPromise
      ? await indexPromise
      : await TopicUtils.fetchSourceIndex(sourceId);
    document.title = `${fullData.title} | 21st Memory`;
    const titleEl = document.getElementById('source-hero-title');
    if (titleEl && fullData.title) titleEl.textContent = fullData.title;

    const data = {
      ...fullData,
      topics: TopicUtils.normalizeTopicsFromIndex(fullData.topics || [])
    };
    topicsPageState.data = data;

    const stats = TopicUtils.countTopicStats(data.topics);
    topicsPageState.stats = stats;
    renderSourceHeader(data, sourceId, stats);
    if (headerEl) headerEl.setAttribute('aria-busy', 'false');
    RenderUtils.setupImageFallbacks(headerEl);

    container.innerHTML = `
      <div id="topics-controls"></div>
      <div id="topics-main-root-section" hidden></div>
      <div class="topics-categories-section">
        <div class="flex items-center justify-between gap-4 mb-10">
          <h2 class="text-4xl font-semibold tracking-tight">Topics by Category</h2>
          ${TREE_COLLAPSED_SERIES.has(sourceId)
            ? '<p class="hidden md:block text-xs text-mem-dim tracking-wide m-0">Open a limb to see its topics</p>'
            : '<p class="hidden md:block text-xs text-mem-dim tracking-wide m-0">Click any card to dive deep</p>'}
        </div>
        <div id="topics-list"></div>
      </div>
    `;

    // URL first (share/refresh), then nav-return overrides for Back fidelity
    applyTopicsFiltersFromUrl();
    const restoring = applyPendingTopicsFilters();
    // Drop invalid category ids from URL / restore
    if (
      topicsPageState.filters.category !== 'all' &&
      !data.topics.some((t) => t.id === topicsPageState.filters.category)
    ) {
      topicsPageState.filters.category = 'all';
    }
    renderFilterControls();
    renderTopicsList();
    if (container) container.setAttribute('aria-busy', 'false');
    syncTopicsUrlFromState();
    TopicUtils.animateProgressBars(headerEl);

    TopicUtils.attachTopicNavCapture(container, getTopicsNavExtraState);
    TopicUtils.attachTopicNavCapture(headerEl, getTopicsNavExtraState);

    const restored = (restoring || TopicUtils.peekNavReturnState()?.page === 'topics')
      ? finishTopicsScrollRestore()
      : null;
    if (!restored && topicsPendingHash) {
      const target = openTreeAncestors(topicsPendingHash);
      if (target) {
        scrollTreeTargetIntoView(topicsPendingHash);
      } else {
        TopicUtils.applyCapturedHash(topicsPendingHash, { delay: 80 });
      }
      topicsPendingHash = null;
    }
  } catch (e) {
    console.error('Topics load error:', e);
    const sourceId = topicsPageState.sourceId || rawSource || 'unknown';
    const errorHtml = `
      <div class="text-center py-20">
        <div class="text-red-400 text-xl mb-4">Could not load topics data</div>
        <p class="text-mem-soft max-w-md mx-auto">${TopicUtils.escapeHtml(e.message)}</p>
        <p class="text-sm mt-8 text-mem-muted">Check the browser console (F12) for more details.<br>
        Make sure <strong>data/${TopicUtils.escapeHtml(sourceId)}-topics-index.json</strong> exists and is valid JSON.</p>
        <a href="codex.html" class="btn-primary">← Back to Codex</a>
      </div>`;
    if (headerEl) {
      headerEl.setAttribute('aria-busy', 'false');
      headerEl.innerHTML = errorHtml;
    }
    if (container) {
      container.setAttribute('aria-busy', 'false');
      container.innerHTML = errorHtml;
    }
  }
}

function initTopicsPage() {
  initSeriesHeroLightbox();
  TopicUtils.disableNativeScrollRestoration();
  topicsPendingHash = TopicUtils.captureAndClearHash();
  loadSourceViewer();
  if (typeof window.matchMedia === 'function') {
    const treeQuery = window.matchMedia(TREE_MOBILE_QUERY);
    const onTreeViewport = () => {
      if (!topicsPageState.data) return;
      renderTopicsList();
    };
    if (treeQuery.addEventListener) treeQuery.addEventListener('change', onTreeViewport);
    else if (treeQuery.addListener) treeQuery.addListener(onTreeViewport);
  }

  // bfcache: page already has correct scroll/DOM — drop pending restore so it does not re-fire later
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    TopicUtils.consumeNavReturnState((data) =>
      data.page === 'topics' && (!data.sourceId || data.sourceId === topicsPageState.sourceId)
    );
  });
}

document.addEventListener('DOMContentLoaded', initTopicsPage);