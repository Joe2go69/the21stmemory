// Shared Navbar + Footer — interactivity (chrome is inlined at build time)

const CODEX_PAGES = new Set([
  'codex.html',
  'topics.html',
  'deep-dive.html'
]);
const QUIZ_PAGES = new Set(['quizzes.html']);
const NETWORK_PAGES = new Set(['network.html', 'community.html']);
const HOME_PAGES = new Set(['index.html']);
const INDEX_SECTION_LINKS = new Set([
  'index.html#about',
  'index.html#codex',
  'index.html#oracle',
  'index.html#media'
]);
const SUPPORT_PAGES = new Set(['support.html']);
const SOURCE_PAGES = new Set(['source.html', 'mega-breakdown.html']);

/** Home (and footer) hash targets that need measured scroll under the fixed nav */
const MEASURED_SCROLL_HASHES = new Set(['oracle', 'media', 'about', 'codex', 'give', 'support', 'long-awaited-ascension-process']);

function isCodexFamilyPage(pageBasename) {
  if (CODEX_PAGES.has(pageBasename)) return true;
  // Static series pages: series-{id}.html
  if (/^series-[\w-]+\.html$/.test(pageBasename || '')) return true;
  // Static dive pages live under /dive/{source}/{topic}.html
  const path = (window.location.pathname || '').replace(/\\/g, '/');
  return path.includes('/dive/');
}

function isQuizFamilyPage(pageBasename) {
  if (QUIZ_PAGES.has(pageBasename)) return true;
  // Nested quizzes live under /quiz/ (e.g. quiz/alice/...)
  const path = (window.location.pathname || '').replace(/\\/g, '/');
  return path.includes('/quiz/');
}

function isListenFamilyPage() {
  const path = (window.location.pathname || '').replace(/\\/g, '/');
  return path.includes('/listen/');
}

function isComicsFamilyPage() {
  // Comics pages live under /comics/ (hub + reader pages).
  const path = (window.location.pathname || '').replace(/\\/g, '/');
  return path.includes('/comics/');
}

/**
 * Smaller display copies of topic art (images/thumbs/{series}/{name}-{w}.webp,
 * built by scripts/generate-image-variants.js). Used only where art is shown
 * small; infographics and zoom/lightbox views always load the original.
 */
const TOPIC_VARIANT_WIDTHS = [320, 640, 960];
const SERIES_HERO_WIDTHS = [480, 800];

function encodeImagePath(p) {
  return String(p || '').split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

function topicImageSrcset(rel, basePath = '') {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\.?\//, '');
  const m = /^images\/(alice|breakdown|ascension|revelations|special-requests)\/([^/]+)\.webp$/i.exec(clean);
  if (!m || /placeholder/i.test(clean)) return '';
  const parts = TOPIC_VARIANT_WIDTHS.map(
    (w) => `${basePath}${encodeImagePath(`images/thumbs/${m[1]}/${m[2]}-${w}.webp`)} ${w}w`
  );
  parts.push(`${basePath}${encodeImagePath(clean)} 1400w`);
  return parts.join(', ');
}

/** ` srcset="…" sizes="…" data-srcset-fallback` for an <img>, or '' when no variants apply. */
function topicImageSrcsetAttrs(rel, sizes, basePath = '') {
  const srcset = topicImageSrcset(rel, basePath);
  if (!srcset) return '';
  return ` srcset="${srcset}" sizes="${sizes}" data-srcset-fallback`;
}

/** Series hero (portrait card art) srcset attrs. */
function seriesHeroSrcsetAttrs(sourceId, fullSrc, sizes) {
  if (!/^(alice|breakdown|ascension|revelations|special-requests|mind-map)$/.test(String(sourceId || ''))) return '';
  if (!/-codex-card\.webp$/.test(String(fullSrc || ''))) return '';
  const parts = SERIES_HERO_WIDTHS.map(
    (w) => `images/thumbs/series/${sourceId}-codex-card-${w}.webp ${w}w`
  );
  parts.push(`${encodeImagePath(fullSrc)} 1152w`);
  return ` srcset="${parts.join(', ')}" sizes="${sizes}" data-srcset-fallback`;
}

// If a small copy is ever missing, drop the srcset and load the original
// instead of showing a broken / fallback image. Capture phase runs before the
// image's own error handlers, which are skipped for this one retry.
document.addEventListener('error', (event) => {
  const img = event.target;
  if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-srcset-fallback')) return;
  if (!img.hasAttribute('srcset')) return;
  img.removeAttribute('data-srcset-fallback');
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  event.stopImmediatePropagation();
}, true);

if (typeof window !== 'undefined') {
  window.topicImageSrcset = topicImageSrcset;
  window.topicImageSrcsetAttrs = topicImageSrcsetAttrs;
  window.seriesHeroSrcsetAttrs = seriesHeroSrcsetAttrs;
}

function initDeferredAnalytics() {
  if (window.__gtagInit) return;
  window.__gtagInit = true;
  // Queue the page view right away — gtag.js replays dataLayer when it
  // arrives, so nothing is lost while the 180 KB library waits.
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag('js', new Date());
  gtag('config', 'G-45Z17E0XTZ');

  const EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
  let timer = 0;
  const load = () => {
    if (window.__gtagLoaded) return;
    window.__gtagLoaded = true;
    clearTimeout(timer);
    EVENTS.forEach((type) => window.removeEventListener(type, load, { passive: true }));
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=G-45Z17E0XTZ';
    document.head.appendChild(script);
  };

  // Load gtag.js on the first interaction, or once the page has finished
  // loading and the main thread is idle (2.5 s fallback) — never during
  // first paint, so it stays off the mobile critical path.
  EVENTS.forEach((type) => window.addEventListener(type, load, { once: true, passive: true }));
  const schedule = () => {
    timer = setTimeout(() => {
      if ('requestIdleCallback' in window) {
        requestIdleCallback(load, { timeout: 2500 });
      } else {
        load();
      }
    }, 2500);
  };
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
}

/** Fade + peek for horizontal chip rows that overflow. */
const overflowFadeEntries = new Set();

function bindOverflowFade(scroller, wrap) {
  if (!scroller) return;
  const host = wrap || scroller;
  const entry = { scroller, host };
  const update = () => {
    if (!scroller.isConnected) {
      overflowFadeEntries.delete(entry);
      return;
    }
    const canScroll = scroller.scrollWidth > scroller.clientWidth + 8;
    const scrolled = scroller.scrollLeft > 8;
    const nearEnd = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 8;
    host.classList.toggle('is-scrollable', canScroll);
    host.classList.toggle('has-scrolled', scrolled);
    host.classList.toggle('is-at-end', nearEnd || !canScroll);
  };
  overflowFadeEntries.add(entry);
  if (!scroller.dataset.overflowFadeBound) {
    scroller.dataset.overflowFadeBound = 'true';
    scroller.addEventListener('scroll', update, { passive: true });
  }
  if (!window.__overflowFadeResizeBound) {
    window.__overflowFadeResizeBound = true;
    window.addEventListener('resize', () => {
      overflowFadeEntries.forEach((item) => {
        if (!item.scroller.isConnected) {
          overflowFadeEntries.delete(item);
          return;
        }
        const canScroll = item.scroller.scrollWidth > item.scroller.clientWidth + 8;
        const scrolled = item.scroller.scrollLeft > 8;
        const nearEnd = item.scroller.scrollLeft + item.scroller.clientWidth >= item.scroller.scrollWidth - 8;
        item.host.classList.toggle('is-scrollable', canScroll);
        item.host.classList.toggle('has-scrolled', scrolled);
        item.host.classList.toggle('is-at-end', nearEnd || !canScroll);
      });
    }, { passive: true });
  }
  update();
  requestAnimationFrame(() => requestAnimationFrame(update));
}

if (typeof window !== 'undefined') {
  window.bindOverflowFade = bindOverflowFade;
}

const VAULT_SELECT_SELECTOR = 'select.codex-sort-select, select.quiz-hub-sort-select, select.video-lang-select';
const VAULT_CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

function escapeVaultText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function closeVaultSelects(except) {
  document.querySelectorAll('.vault-select.is-open').forEach((wrap) => {
    if (except && wrap === except) return;
    wrap.classList.remove('is-open');
    const trigger = wrap.querySelector('.vault-select__trigger');
    const menu = wrap.querySelector('.vault-select__menu');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    if (menu) menu.hidden = true;
  });
}

function paintVaultSelect(wrap) {
  const select = wrap.querySelector('select');
  const trigger = wrap.querySelector('.vault-select__trigger');
  const menu = wrap.querySelector('.vault-select__menu');
  if (!select || !trigger || !menu) return;

  const current = select.options[select.selectedIndex];
  const label = current ? current.textContent.trim() : '';
  const isLang = wrap.classList.contains('vault-select--lang');
  const prefix = isLang ? '<span class="vault-select__prefix">Watch in</span>' : '';
  trigger.innerHTML = `${prefix}<span class="vault-select__value">${escapeVaultText(label)}</span><span class="vault-select__chevron">${VAULT_CHEVRON}</span>`;
  if (isLang) {
    trigger.setAttribute('aria-label', label ? `Watch in ${label}` : 'Video language');
  } else {
    // Name = purpose + the visible value, e.g. "Sort transmissions: Featured"
    // (WCAG 2.5.3: the accessible name contains the visible text).
    const base = trigger.dataset.baseLabel || select.getAttribute('aria-label') || 'Choose an option';
    trigger.setAttribute('aria-label', label ? `${base}: ${label}` : base);
  }

  menu.innerHTML = Array.from(select.options).map((opt) => {
    const selected = opt.value === select.value;
    return `<li role="option" class="vault-select__option${selected ? ' is-selected' : ''}" data-value="${escapeVaultText(opt.value)}" aria-selected="${selected ? 'true' : 'false'}" tabindex="-1">${escapeVaultText(opt.textContent.trim())}</li>`;
  }).join('');
}

function setVaultSelectValue(wrap, value) {
  const select = wrap.querySelector('select');
  if (!select || select.value === value) {
    closeVaultSelects();
    wrap.querySelector('.vault-select__trigger')?.focus();
    return;
  }
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  paintVaultSelect(wrap);
  closeVaultSelects();
  wrap.querySelector('.vault-select__trigger')?.focus();
}

function openVaultSelect(wrap) {
  closeVaultSelects(wrap);
  paintVaultSelect(wrap);
  wrap.classList.add('is-open');
  const trigger = wrap.querySelector('.vault-select__trigger');
  const menu = wrap.querySelector('.vault-select__menu');
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
  if (menu) menu.hidden = false;
  const selected = menu?.querySelector('.is-selected') || menu?.querySelector('[role="option"]');
  selected?.focus();
}

function enhanceVaultSelect(select) {
  if (!select || select.closest('.vault-select')) return;

  const wrap = document.createElement('div');
  wrap.className = 'vault-select';
  if (select.classList.contains('video-lang-select')) wrap.classList.add('vault-select--lang');

  const parent = select.parentNode;
  if (parent && parent.tagName === 'LABEL') {
    parent.parentNode.insertBefore(wrap, parent.nextSibling);
  } else {
    parent.insertBefore(wrap, select);
  }
  wrap.appendChild(select);
  if (select.id) {
    document.querySelectorAll(`label[for="${select.id}"]`).forEach((label) => {
      label.removeAttribute('for');
    });
  }
  select.classList.add('vault-select__native');
  select.setAttribute('tabindex', '-1');
  select.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'vault-select__trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.dataset.baseLabel = select.getAttribute('aria-label') || 'Choose an option';
  trigger.setAttribute('aria-label', trigger.dataset.baseLabel);

  const menu = document.createElement('ul');
  menu.className = 'vault-select__menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;

  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  paintVaultSelect(wrap);

  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    if (wrap.classList.contains('is-open')) closeVaultSelects();
    else openVaultSelect(wrap);
  });

  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openVaultSelect(wrap);
    }
  });

  menu.addEventListener('click', (event) => {
    const option = event.target.closest('[data-value]');
    if (!option) return;
    event.preventDefault();
    setVaultSelectValue(wrap, option.getAttribute('data-value'));
  });

  menu.addEventListener('keydown', (event) => {
    const options = Array.from(menu.querySelectorAll('[role="option"]'));
    const index = options.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeVaultSelects();
      trigger.focus();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      options[Math.min(options.length - 1, index + 1)]?.focus();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      options[Math.max(0, index - 1)]?.focus();
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      options[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      options[options.length - 1]?.focus();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const active = document.activeElement?.closest('[data-value]');
      if (active) setVaultSelectValue(wrap, active.getAttribute('data-value'));
    }
  });

  select.addEventListener('change', () => paintVaultSelect(wrap));
}

function initVaultSelects(root = document) {
  root.querySelectorAll(VAULT_SELECT_SELECTOR).forEach(enhanceVaultSelect);
}

if (typeof window !== 'undefined') {
  window.initVaultSelects = initVaultSelects;
}

function supportPageUrl() {
  const navHref = document.querySelector('a.nav-link[data-nav="support"]')?.getAttribute('href') || 'support.html';
  const dest = navHref.split('#')[0];
  return /support\.html$/i.test(dest) ? dest : 'support.html';
}

function onSupportHub() {
  return SUPPORT_PAGES.has(normalizePage(window.location.pathname));
}

/** Old bookmarks and leftover #support links go to the dedicated Support page. */
function initSupportHashRedirect() {
  const go = () => {
    const hash = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    if (hash !== 'support') return;
    if (onSupportHub()) return;
    window.location.replace(supportPageUrl());
  };

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    const id = hashIdFromHref(link.getAttribute('href') || '');
    if (id !== 'support') return;
    if (onSupportHub() && document.getElementById('support')) return;
    e.preventDefault();
    window.location.href = supportPageUrl();
  });

  go();
  window.addEventListener('hashchange', go);
}

function initSharedComponents() {
  initSupportHashRedirect();
  setActiveNavLink();
  initSectionScrollSpy();
  initSkipToContent();
  initMobileMenu();
  initNavDropdowns();
  initNavbarScrollState();
  initBackToTop();
  initFooterSupportCopy();
  initSupportShare();
  initFooterSupportTabs();
  initMeasuredSectionScroll();
  initDeferredAnalytics();
  initVaultSelects();
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.vault-select')) closeVaultSelects();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeVaultSelects();
  });
  setTimeout(initScrollAnimations, 250);
}

/**
 * Scroll a section so its top sits cleanly just under the fixed navbar.
 * CSS scroll-margin + html scroll-padding stack and misalign (Oracle showed
 * Codex CTAs under the nav). Measure nav height instead.
 */
function getFixedNavOffset() {
  const nav = document.querySelector('.navbar');
  const h = nav ? nav.getBoundingClientRect().height : 80;
  return h + 12; // tight gap under nav — section eyebrow lands cleanly
}

function realignMeasuredHash() {
  const id = (window.location.hash || '').replace(/^#/, '').toLowerCase();
  if (!MEASURED_SCROLL_HASHES.has(id)) return false;
  if (!document.getElementById(id)) return false;
  return scrollToSectionId(id, { smooth: false });
}

function scrollToSectionId(id, { smooth = true } = {}) {
  if (!id) return false;
  const target = document.getElementById(id);
  if (!target) return false;
  const top = target.getBoundingClientRect().top + window.scrollY - getFixedNavOffset();
  window.scrollTo({
    top: Math.max(0, top),
    behavior: smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'smooth'
      : 'auto'
  });
  return true;
}

/** @deprecated Support is a page; prefer support.html or #give */
function scrollToSupport(opts) {
  if (document.getElementById('give')) return scrollToSectionId('give', opts);
  if (onSupportHub() && document.getElementById('support')) {
    return scrollToSectionId('support', opts);
  }
  return false;
}

function hashIdFromHref(href) {
  if (!href) return '';
  const i = href.lastIndexOf('#');
  if (i < 0) return '';
  return href.slice(i + 1).split('?')[0].trim().toLowerCase();
}

function isSameDocumentHref(href) {
  if (!href || href.startsWith('#')) return true;
  try {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return false;
    const here = (window.location.pathname.replace(/\/$/, '') || '/').toLowerCase();
    const there = (url.pathname.replace(/\/$/, '') || '/').toLowerCase();
    // Treat / and /index.html as the same page
    const normalize = (p) => {
      if (p.endsWith('/index.html')) return p.slice(0, -10) || '/';
      if (p.endsWith('index.html')) return p.slice(0, -10) || '/';
      return p;
    };
    return normalize(there) === normalize(here);
  } catch (_) {
    return false;
  }
}

function initMeasuredSectionScroll() {
  const selector = Array.from(MEASURED_SCROLL_HASHES)
    .map((id) => `a[href="#${id}"], a[href$="#${id}"]`)
    .join(', ');

  document.querySelectorAll(selector).forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href') || '';
      const id = hashIdFromHref(href);
      if (!MEASURED_SCROLL_HASHES.has(id)) return;
      if (!document.getElementById(id)) return;
      if (!isSameDocumentHref(href)) return;

      e.preventDefault();
      scrollToSectionId(id, { smooth: true });
      if (history.pushState) {
        history.pushState(null, '', `#${id}`);
      } else {
        window.location.hash = id;
      }
      setActiveNavLink(`index.html#${id}`);
    });
  });

  const alignIfMeasuredHash = () => {
    requestAnimationFrame(() => {
      realignMeasuredHash();
      setTimeout(realignMeasuredHash, 50);
    });
  };

  window.realignMeasuredHash = realignMeasuredHash;

  if (document.readyState === 'complete') {
    alignIfMeasuredHash();
  } else {
    window.addEventListener('load', alignIfMeasuredHash, { once: true });
  }
  window.addEventListener('hashchange', alignIfMeasuredHash);
  window.addEventListener('popstate', alignIfMeasuredHash);
}

/**
 * Skip link: real value is keyboard tab-order (bypass nav), not scroll distance.
 * Ensures #main can receive focus so the next Tab lands in content.
 */
function initSkipToContent() {
  const skip = document.querySelector('.skip-link');
  const main = document.getElementById('main');
  if (!skip || !main) return;

  if (!main.hasAttribute('tabindex')) {
    main.setAttribute('tabindex', '-1');
  }

  skip.addEventListener('click', (e) => {
    // Focus main so keyboard users leave the chrome behind
    e.preventDefault();
    main.focus({ preventScroll: false });
    // Nudge slightly so fixed navbar never covers the focus target
    const top = main.getBoundingClientRect().top + window.scrollY - 8;
    if (Math.abs(window.scrollY - top) > 2) {
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
    // Keep hash in URL for consistency
    if (history.replaceState) {
      history.replaceState(null, '', '#main');
    } else {
      window.location.hash = 'main';
    }
  });
}

/** Adds .is-scrolled to navbar after leaving the top — denser glass, stronger edge glow. */
function initNavbarScrollState() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  const threshold = 12;
  let ticking = false;

  const update = () => {
    const scrolled = window.scrollY > threshold;
    navbar.classList.toggle('is-scrolled', scrolled);
    ticking = false;
  };

  update();
  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true }
  );
}

function initFooterSupportCopy() {
  // Bind every copy button on the page (support page has several:
  // Bitcoin address, Muse code, plus the footer one). Binding only
  // the first match left the others dead.
  document.querySelectorAll('.footer-support-copy').forEach((copyBtn) => {
  const targetId = copyBtn.getAttribute('data-copy-target');
  const target = targetId ? document.getElementById(targetId) : null;
  // Prefer inner label span so button sheen/stacking stays intact
  const labelEl = copyBtn.querySelector('span') || copyBtn;
  const originalLabel = (labelEl.textContent || '').trim() || 'Copy address';

  const setLabel = (value) => {
    labelEl.textContent = value;
  };

  copyBtn.addEventListener('click', async () => {
    // Prefer full address from data-copy-text (display may be truncated)
    const text = (
      copyBtn.getAttribute('data-copy-text') ||
      (target && (target.getAttribute('title') || target.textContent)) ||
      ''
    ).trim();
    if (!text) return;

    let copied = false;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (_) { /* fall through to legacy copy */ }
    }

    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand('copy');
      } catch (_) {
        copied = false;
      }
      document.body.removeChild(ta);
    }

    if (copied) {
      setLabel('Copied');
      copyBtn.classList.add('copied');
      copyBtn.setAttribute('aria-live', 'polite');
      setTimeout(() => {
        setLabel(originalLabel);
        copyBtn.classList.remove('copied');
      }, 2000);
    } else {
      setLabel('Copy failed');
      copyBtn.setAttribute('aria-live', 'assertive');
      setTimeout(() => {
        setLabel(originalLabel);
      }, 2500);
    }
  });
  });
}

/** Support page "Share a link": native share sheet, else copy the link. */
function initSupportShare() {
  document.querySelectorAll('[data-support-share]').forEach((btn) => {
    if (btn.dataset.shareBound) return;
    btn.dataset.shareBound = '1';
    const originalLabel = (btn.textContent || '').trim() || 'Share a link';
    const flash = (label) => {
      btn.textContent = label;
      btn.setAttribute('aria-live', 'polite');
      setTimeout(() => { btn.textContent = originalLabel; }, 2000);
    };
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-share-url') || window.location.origin + '/codex.html';
      const title = btn.getAttribute('data-share-title') || document.title;
      const text = btn.getAttribute('data-share-text') || '';
      if (navigator.share) {
        try {
          await navigator.share(text ? { title, text, url } : { title, url });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      let copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          copied = true;
        } catch (_) { /* fall through */ }
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { copied = document.execCommand('copy'); } catch (_) { copied = false; }
        document.body.removeChild(ta);
      }
      flash(copied ? 'Link copied' : url);
    });
  });
}

function initFooterSupportTabs() {
  const root = document.querySelector('[data-footer-tabs]');
  if (!root) return;

  const tabs = Array.from(root.querySelectorAll('[role="tab"][data-footer-tab]'));
  const panels = Array.from(root.querySelectorAll('[role="tabpanel"]'));
  if (!tabs.length || !panels.length) return;

  const activate = (id, { focus = false } = {}) => {
    tabs.forEach((tab) => {
      const selected = tab.getAttribute('data-footer-tab') === id;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    panels.forEach((panel) => {
      const match = panel.id === `footer-panel-${id}`;
      panel.classList.toggle('is-active', match);
      if (match) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activate(tab.getAttribute('data-footer-tab'));
    });
    tab.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(tab);
      if (i < 0) return;
      let next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      activate(tabs[next].getAttribute('data-footer-tab'), { focus: true });
    });
  });
}

function initBackToTop() {
  let btn = document.getElementById('back-to-top');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'back-to-top';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML =
      '<svg class="back-to-top__icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
    document.body.appendChild(btn);
  }

  // Inline positioning so overflow / late CSS cannot pin the control off-screen.
  btn.style.setProperty('position', 'fixed', 'important');
  btn.style.setProperty('right', 'calc(1.1rem + env(safe-area-inset-right, 0px))', 'important');
  btn.style.setProperty('bottom', 'calc(1.1rem + env(safe-area-inset-bottom, 0px))', 'important');
  btn.style.setProperty('left', 'auto', 'important');
  btn.style.setProperty('top', 'auto', 'important');
  btn.style.setProperty('z-index', '2147483646', 'important');

  const SHOW_AFTER = 220;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let scrollTicking = false;

  const scrollY = () =>
    window.pageYOffset ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0;

  const sync = () => {
    const show = scrollY() > SHOW_AFTER;
    btn.classList.toggle('is-visible', show);
    btn.classList.toggle('visible', show);
    btn.setAttribute('aria-hidden', show ? 'false' : 'true');
    btn.style.setProperty('opacity', show ? '1' : '0', 'important');
    btn.style.setProperty('visibility', show ? 'visible' : 'hidden', 'important');
    btn.style.setProperty('pointer-events', show ? 'auto' : 'none', 'important');
    scrollTicking = false;
  };

  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(sync);
  }, { passive: true });
  document.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(sync);
  }, { passive: true, capture: true });

  btn.addEventListener('click', () => {
    const behavior = reduceMotion ? 'auto' : 'smooth';
    try {
      window.scrollTo({ top: 0, behavior });
    } catch (_e) {
      window.scrollTo(0, 0);
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });

  sync();
}

// Below this width the header shows the menu button and the grouped panel (phones and tablets).
const NAV_DESKTOP_MIN = 1100;

function getMobileMenuFocusables(mobileMenu) {
  return Array.from(
    mobileMenu.querySelectorAll(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
}

function ensureMobileMenuOverlay() {
  let overlay = document.getElementById('mobile-menu-overlay');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'mobile-menu-overlay';
  overlay.className = 'mobile-menu-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  document.body.appendChild(overlay);
  return overlay;
}

// Background scroll lock while the phone menu is open. Fixing <body> in place
// (rather than overflow:hidden alone) also holds on iOS Safari.
let mobileMenuScrollY = null;

function lockMobileMenuScroll() {
  if (mobileMenuScrollY !== null) return;
  mobileMenuScrollY = window.scrollY || window.pageYOffset || 0;
  const body = document.body;
  body.style.position = 'fixed';
  body.style.top = `-${mobileMenuScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
}

function unlockMobileMenuScroll() {
  if (mobileMenuScrollY === null) return;
  const y = mobileMenuScrollY;
  mobileMenuScrollY = null;
  const body = document.body;
  body.style.position = '';
  body.style.top = '';
  body.style.left = '';
  body.style.right = '';
  body.style.width = '';
  const html = document.documentElement;
  const prev = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo(0, y);
  html.style.scrollBehavior = prev;
}

function closeMobileMenu(mobileBtn, mobileMenu, overlay) {
  if (!mobileMenu.classList.contains('open') && !document.body.classList.contains('menu-open')) {
    return;
  }
  mobileMenu.classList.remove('open');
  mobileBtn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('menu-open');
  unlockMobileMenuScroll();
  if (overlay) {
    overlay.classList.remove('is-visible');
    overlay.setAttribute('aria-hidden', 'true');
  }
  const svg = mobileBtn.querySelector('svg');
  if (svg) {
    svg.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />`;
  }
  mobileBtn.classList.remove('active-glow');
}

function openMobileMenu(mobileBtn, mobileMenu, overlay) {
  mobileMenu.classList.add('open');
  mobileBtn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('menu-open');
  lockMobileMenuScroll();
  if (overlay) {
    overlay.classList.add('is-visible');
    overlay.setAttribute('aria-hidden', 'false');
  }
  const svg = mobileBtn.querySelector('svg');
  if (svg) {
    svg.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />`;
  }
  mobileBtn.classList.add('active-glow');

  // Move focus into the drawer for keyboard users
  const first = getMobileMenuFocusables(mobileMenu)[0];
  if (first) {
    requestAnimationFrame(() => first.focus());
  }
}


// Desktop grouped dropdowns (Explore, Watch & Listen, Read, About the archive).
function initNavDropdowns() {
  const groups = Array.from(document.querySelectorAll('.nav-links .nav-group'));
  if (!groups.length) return;
  const closeAll = (except) => {
    groups.forEach((g) => {
      if (g === except) return;
      g.classList.remove('is-open');
      const b = g.querySelector('.nav-group-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  };
  const setOpen = (g, open) => {
    g.classList.toggle('is-open', open);
    g.querySelector('.nav-group-btn').setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  groups.forEach((g) => {
    const btn = g.querySelector('.nav-group-btn');
    const panel = g.querySelector('.nav-drop');
    if (!btn || !panel) return;
    btn.addEventListener('click', () => {
      const open = !g.classList.contains('is-open');
      closeAll(g);
      setOpen(g, open);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        closeAll(g);
        setOpen(g, true);
        const first = panel.querySelector('a[href]');
        if (first) first.focus();
      }
    });
    g.addEventListener('keydown', (e) => {
      if (!g.classList.contains('is-open')) return;
      const items = Array.from(panel.querySelectorAll('a[href]'));
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i >= 0) {
        e.preventDefault();
        items[(i + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp' && i >= 0) {
        e.preventDefault();
        if (i === 0) btn.focus();
        else items[i - 1].focus();
      }
    });
    g.addEventListener('focusout', (e) => {
      if (!g.contains(e.relatedTarget)) setOpen(g, false);
    });
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.nav-links .nav-group')) closeAll();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = groups.find((g) => g.classList.contains('is-open'));
    if (!open) return;
    setOpen(open, false);
    const btn = open.querySelector('.nav-group-btn');
    if (open.contains(document.activeElement) || document.activeElement === document.body) btn.focus();
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth < NAV_DESKTOP_MIN) closeAll();
  });
}

function initMobileMenu() {
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (!mobileBtn || !mobileMenu) return;

  const overlay = ensureMobileMenuOverlay();

  const syncMobileMenuState = () => {
    if (window.innerWidth >= NAV_DESKTOP_MIN) {
      closeMobileMenu(mobileBtn, mobileMenu, overlay);
    }
  };

  window.addEventListener('resize', syncMobileMenuState);

  mobileBtn.addEventListener('click', () => {
    if (window.innerWidth >= NAV_DESKTOP_MIN) return;
    if (mobileMenu.classList.contains('open')) {
      closeMobileMenu(mobileBtn, mobileMenu, overlay);
    } else {
      openMobileMenu(mobileBtn, mobileMenu, overlay);
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!mobileMenu.classList.contains('open')) return;
    if (mobileMenu.contains(e.target) || mobileBtn.contains(e.target)) return;
    closeMobileMenu(mobileBtn, mobileMenu, overlay);
  }, true);

  overlay.addEventListener('click', () => {
    closeMobileMenu(mobileBtn, mobileMenu, overlay);
    mobileBtn.focus();
  });

  mobileMenu.querySelectorAll('a[href]').forEach((link) => {
    link.addEventListener('click', () => closeMobileMenu(mobileBtn, mobileMenu, overlay));
  });

  document.addEventListener('keydown', (e) => {
    if (!mobileMenu.classList.contains('open')) return;

    if (e.key === 'Escape') {
      closeMobileMenu(mobileBtn, mobileMenu, overlay);
      mobileBtn.focus();
      return;
    }

    // Focus trap inside the open menu
    if (e.key !== 'Tab') return;
    const focusables = getMobileMenuFocusables(mobileMenu);
    if (!focusables.length) return;

    // Include the hamburger so Shift+Tab from first link can reach it… but keep loop in menu for simplicity
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (e.shiftKey) {
      if (active === first || active === mobileBtn) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

function escapeRumbleText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Dark-first Rumble iframe so about:blank / player chrome cannot flash white. */
function renderRumbleEmbedHtml(embedUrl, title) {
  const safeUrl = escapeRumbleText(embedUrl);
  const safeTitle = escapeRumbleText(title || 'Video');
  return (
    `<iframe src="${safeUrl}" width="100%" height="100%" allowfullscreen` +
    ` class="w-full h-full absolute inset-0 border-0 video-embed-frame"` +
    ` title="${safeTitle}"` +
    ` style="color-scheme:dark;background-color:#0F0A1F"` +
    ` allow="autoplay; encrypted-media; picture-in-picture; fullscreen"></iframe>` +
    `<div class="video-embed-cover" aria-hidden="true"></div>`
  );
}

function revealRumbleEmbed(wrap) {
  const cover = wrap && wrap.querySelector('.video-embed-cover');
  if (!cover) return;
  let hidden = false;
  const hide = () => {
    if (hidden || !cover.isConnected) return;
    hidden = true;
    cover.classList.add('is-gone');
    setTimeout(() => cover.remove(), 320);
  };
  const iframe = wrap.querySelector('iframe');
  if (iframe) iframe.addEventListener('load', () => setTimeout(hide, 300), { once: true });
  setTimeout(hide, 2400);
}

if (typeof window !== 'undefined') {
  window.renderRumbleEmbedHtml = renderRumbleEmbedHtml;
  window.revealRumbleEmbed = revealRumbleEmbed;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSharedComponents);
} else {
  initSharedComponents();
}

function initScrollAnimations() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cards = document.querySelectorAll('.content-card, .channel-card, .source-card, .lesson-content-card');
  if (!cards.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        el.classList.add('section-card', 'visible');
        obs.unobserve(el);
      }
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -60px 0px'
  });

  cards.forEach(card => {
    if (!card.classList.contains('static-card')) {
      observer.observe(card);
    }
  });
}

function normalizePage(pathname) {
  // Strip trailing slashes first: a folder link like 'comics/' must not
  // collapse to 'index.html' (that made Comics read as the home page).
  const clean = String(pathname || '').replace(/\/+$/, '');
  const page = clean.split('/').pop() || 'index.html';
  return page === '' ? 'index.html' : page;
}

function isNavLinkActive(href, currentPath, currentHash) {
  if (!href || href.startsWith('http') || href.includes('://')) return false;

  const [linkPathRaw, linkHashPart] = href.split('#');
  // Normalize nested paths (e.g. ../../index.html from quiz/alice/)
  const linkPath = normalizePage(linkPathRaw || 'index.html');
  const linkHash = linkHashPart ? '#' + linkHashPart : '';

  if (linkPath === 'codex.html' && isCodexFamilyPage(currentPath)) {
    return true;
  }

  if (linkPath === 'quizzes.html' && isQuizFamilyPage(currentPath)) {
    return true;
  }

  if (linkPath === 'comics' && isComicsFamilyPage()) {
    return true;
  }

  if (linkPath === 'listen' && isListenFamilyPage()) {
    return true;
  }

  if ((linkPath === 'network.html' || linkPath === 'community.html') && NETWORK_PAGES.has(currentPath)) {
    return true;
  }

  if (linkPath === 'support.html' && SUPPORT_PAGES.has(currentPath)) {
    return true;
  }

  if (linkPath === 'source.html' && SOURCE_PAGES.has(currentPath)) {
    return true;
  }

  if (linkPath === 'index.html' && HOME_PAGES.has(currentPath)) {
    if (linkHash) return currentHash === linkHash;
    return !currentHash;
  }

  if (!linkHash && linkPath === currentPath) {
    return true;
  }

  return false;
}

function setActiveNavLink(activeHref) {
  const navLinks = document.querySelectorAll('.nav-link');
  if (!navLinks.length) return;

  const currentPath = normalizePage(window.location.pathname);
  const currentHash = window.location.hash;

  // A "page not found" is not any section of the site, so nothing is current.
  const isNotFound = document.body && document.body.dataset.page === '404';

  navLinks.forEach(link => {
    link.classList.remove('active');
    link.removeAttribute('aria-current');
    if (isNotFound) return;
    const href = link.getAttribute('href') || '';

    if (activeHref) {
      if (href === activeHref) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
      return;
    }

    if (isNavLinkActive(href, currentPath, currentHash)) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });

  if (!window._activeNavListenersAdded) {
    window._activeNavListenersAdded = true;
    window.addEventListener('hashchange', () => setActiveNavLink());
    document.addEventListener('click', (e) => {
      if (e.target.closest('.nav-link')) {
        setTimeout(() => setActiveNavLink(), 100);
      }
    });
  }
}

function initSectionScrollSpy() {
  if (normalizePage(window.location.pathname) !== 'index.html') return;

  const sections = [
    { id: 'about', href: 'index.html#about' },
    { id: 'codex', href: 'index.html#codex' },
    { id: 'oracle', href: 'index.html#oracle' },
    { id: 'media', href: 'index.html#media' }
  ];

  const observed = sections
    .map(({ id, href }) => {
      const el = document.getElementById(id);
      return el ? { el, href } : null;
    })
    .filter(Boolean);

  if (!observed.length) return;

  let activeHref = window.location.hash
    ? `index.html${window.location.hash}`
    : null;

  const pickActiveSection = (entries) => {
    const visible = entries
      .filter(entry => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

    if (!visible.length) return;
    const match = observed.find(item => item.el === visible[0].target);
    if (match) activeHref = match.href;
    setActiveNavLink(activeHref);
  };

  const observer = new IntersectionObserver(pickActiveSection, {
    threshold: [0.15, 0.35, 0.55],
    rootMargin: '-20% 0px -55% 0px'
  });

  observed.forEach(item => observer.observe(item.el));

  window.addEventListener('hashchange', () => {
    const hashHref = window.location.hash ? `index.html${window.location.hash}` : null;
    if (hashHref && INDEX_SECTION_LINKS.has(hashHref)) {
      activeHref = hashHref;
      setActiveNavLink(activeHref);
    }
  });
}
// Random topic — dice in navbar, homepage strip, dive "Another fragment?"
(function () {
  var script = document.currentScript;
  var base = '';
  if (script && script.src) {
    var m = script.src.match(/^(.*)assets\/js\/shared\.js/);
    if (m) base = m[1];
  }
  var cache = null;
  function goRandom(ev) {
    ev.preventDefault();
    var pick = function (paths) {
      var here = window.location.pathname;
      var pool = paths.filter(function (p) { return p !== here; });
      if (!pool.length) pool = paths;
      window.location.href = pool[Math.floor(Math.random() * pool.length)];
    };
    if (cache) { pick(cache); return; }
    fetch(base + 'data/dive-manifest.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        cache = (data.pages || []).filter(function (p) { return p.live && p.path; }).map(function (p) { return p.path; });
        if (cache.length) pick(cache);
      })
      .catch(function () { window.location.href = base + 'codex.html'; });
  }
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('.js-random-topic');
    if (el) goRandom(ev);
  });
})();

// Typo-tolerant search (Phase 4 polish, Dec 2026). Exact and prefix matches
// always rank first; this only rescues near-misses such as "anunaki",
// "tartria", "atlatis" or "lemura". Shared by the header search and Codex.
window.SiteFuzzy = window.SiteFuzzy || (function () {
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u2019'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // Rough phonetic fold: doubled letters collapse, ph/ck/y vowels settle.
  function fold(w) {
    return w.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/(.)\1+/g, '$1');
  }
  // Damerau-Levenshtein (optimal string alignment) with an early exit.
  function dist(a, b, max) {
    var la = a.length, lb = b.length, i, j;
    if (Math.abs(la - lb) > max) return max + 1;
    var prev2 = null, prev = [], cur;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur = [i];
      var rowMin = i;
      for (j = 1; j <= lb; j++) {
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[lb];
  }
  function budget(len) { return len >= 7 ? 2 : len >= 4 ? 1 : 0; }
  function wordHits(w, tokens) {
    var max = budget(w.length);
    if (!max) return false;
    var fw = fold(w);
    for (var k = 0; k < tokens.length; k++) {
      var t = tokens[k];
      if (t.length < 3 || t[0] !== w[0]) continue;
      var ft = fold(t);
      if (ft === fw || ft.indexOf(fw) === 0) return true;
      if (dist(fw, ft, max) <= max) return true;
      // Still typing: compare with the start of a longer word.
      if (ft.length > fw.length + 1 && fw.length >= 5 && dist(fw, ft.slice(0, fw.length), 1) <= 1) return true;
    }
    return false;
  }
  /** 0 = every word appears as typed, 1 = some words only match with a typo, Infinity = no match. */
  function score(query, text) {
    var q = norm(query), t = norm(text);
    if (!q) return 0;
    var words = q.split(' '), tokens = null, fuzzy = false;
    for (var i = 0; i < words.length; i++) {
      if (t.indexOf(words[i]) !== -1) continue;
      tokens = tokens || t.split(' ');
      if (!wordHits(words[i], tokens)) return Infinity;
      fuzzy = true;
    }
    return fuzzy ? 1 : 0;
  }
  return { norm: norm, fold: fold, dist: dist, score: score };
})();

// Modernize (Joe, 2026-12-22): shrinking mobile header, site search,
// image shimmer-off, PWA registration. Nothing leaves the device.
(function () {
  var script = document.currentScript;
  var base = '';
  if (script && script.src) {
    var m = script.src.match(/^(.*)assets\/js\/shared\.js/);
    if (m) base = m[1];
  }
  // Shrinking header (mobile)
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      document.body.classList.toggle('header-shrunk', window.scrollY > 90);
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  // Shimmer off once loaded
  document.querySelectorAll('img').forEach(function (img) {
    if (img.complete && img.naturalWidth) img.classList.add('is-loaded');
    else img.addEventListener('load', function () { img.classList.add('is-loaded'); }, { once: true });
  });
  // Site search overlay
  var overlay = document.querySelector('[data-site-search-overlay]');
  if (overlay && overlay.parentNode !== document.body) document.body.appendChild(overlay);
  var input = overlay && overlay.querySelector('[data-site-search-input]');
  var results = overlay && overlay.querySelector('[data-site-search-results]');
  var index = null, lastFocus = null;
  function render(list, q) {
    if (!results) return;
    if (!q) { results.innerHTML = '<p class="site-search__empty">Type to search every topic in the archive.</p>'; return; }
    if (!list.length) { results.innerHTML = '<p class="site-search__empty">No topics match “' + q.replace(/</g, '&lt;') + '”.</p>'; return; }
    results.innerHTML = list.slice(0, 30).map(function (p) {
      return '<a class="site-search__result" href="' + base.replace(/\/$/, '') + p.path + '">' +
        String(p.title).replace(/</g, '&lt;') + '<small>' + String(p.sourceId || '').replace(/-/g, ' ') + '</small></a>';
    }).join('');
  }
  function doSearch() {
    var q = (input.value || '').trim().toLowerCase();
    if (!index) { render([], q); return; }
    if (!q) { render([], ''); return; }
    // Exact matches first (title starts with the query, then every word as
    // typed), then typo-tolerant matches so "anunaki" still finds Anunnaki.
    var nq = window.SiteFuzzy.norm(q);
    var ranked = [];
    index.forEach(function (p, order) {
      var title = window.SiteFuzzy.norm(p.title);
      var s = window.SiteFuzzy.score(q, p.title + ' ' + p.topicId.replace(/-/g, ' '));
      if (s === Infinity) return;
      ranked.push({ p: p, order: order, rank: s === 0 ? (title.indexOf(nq) === 0 ? 0 : 1) : 2 });
    });
    ranked.sort(function (a, b) { return (a.rank - b.rank) || (a.order - b.order); });
    render(ranked.map(function (r) { return r.p; }), q);
  }
  function openSearch() {
    if (!overlay) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    setSearchBackgroundInert(true);
    render([], '');
    if (!index) {
      fetch(base + 'data/dive-manifest.json').then(function (r) { return r.json(); }).then(function (d) {
        index = (d.pages || []).filter(function (p) { return p.live && p.path && p.title; });
        doSearch();
      }).catch(function () { index = []; });
    }
    setTimeout(function () { input && input.focus(); }, 30);
  }
  function closeSearch() {
    if (!overlay) return;
    overlay.hidden = true;
    document.body.style.overflow = '';
    setSearchBackgroundInert(false);
    var target = lastFocus && lastFocus.focus && document.contains(lastFocus) ? lastFocus : document.querySelector('[data-site-search]');
    if (target && target.focus) target.focus();
  }
  // Keep the page behind the dialog out of the tab order and away from screen readers.
  function setSearchBackgroundInert(on) {
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el === overlay || el.tagName === 'SCRIPT') return;
      if (on) {
        if (!el.hasAttribute('data-search-inert')) {
          el.setAttribute('data-search-inert', el.inert ? 'was-inert' : '1');
          el.inert = true;
        }
      } else if (el.hasAttribute('data-search-inert')) {
        if (el.getAttribute('data-search-inert') !== 'was-inert') el.inert = false;
        el.removeAttribute('data-search-inert');
      }
    });
  }
  function searchFocusables() {
    return Array.prototype.filter.call(
      overlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null || el === document.activeElement; }
    );
  }
  document.addEventListener('click', function (ev) {
    if (ev.target.closest && ev.target.closest('[data-site-search]')) openSearch();
    if (ev.target.closest && ev.target.closest('[data-site-search-close]')) closeSearch();
    if (ev.target === overlay) closeSearch();
  });
  if (input) input.addEventListener('input', doSearch);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && overlay && !overlay.hidden) closeSearch();
    if (ev.key === 'Tab' && overlay && !overlay.hidden) {
      var items = searchFocusables();
      if (!items.length) { ev.preventDefault(); return; }
      var first = items[0];
      var last = items[items.length - 1];
      var active = document.activeElement;
      if (!overlay.contains(active)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (ev.shiftKey && active === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
      }
    }
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); openSearch(); }
  });
  // Phase 3 item 3.3: swipe-row cues. Horizontal rows get edge fades on the
  // side(s) where more cards wait off-screen, plus a small "Swipe for more" hint.
  (function () {
    var ROW_SELECTOR = '.series-card-row, .home-shelf__grid, .home-readings, .listen-cards';
    var rows = [];
    function isSwipeable(el) {
      return el.scrollWidth - el.clientWidth > 8 && el.clientWidth > 0;
    }
    function update(el) {
      var max = el.scrollWidth - el.clientWidth;
      var swipe = isSwipeable(el);
      el.classList.toggle('swipe-row', swipe);
      el.classList.toggle('swipe-row--more-left', swipe && el.scrollLeft > 6);
      el.classList.toggle('swipe-row--more-right', swipe && el.scrollLeft < max - 6);
      var hint = el.__swipeHint;
      if (hint) hint.hidden = !(swipe && el.scrollLeft < max - 6);
    }
    function ensureHint(el) {
      if (el.__swipeHint || el.hasAttribute('data-no-swipe-hint')) return;
      var hint = document.createElement('p');
      hint.className = 'swipe-row-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.innerHTML = 'Swipe for more <span aria-hidden="true">→</span>';
      el.insertAdjacentElement('afterend', hint);
      el.__swipeHint = hint;
    }
    function refresh() {
      document.querySelectorAll(ROW_SELECTOR).forEach(function (el) {
        if (rows.indexOf(el) === -1) {
          rows.push(el);
          el.addEventListener('scroll', function () { update(el); }, { passive: true });
          ensureHint(el);
        }
        update(el);
      });
    }
    refresh();
    window.addEventListener('resize', refresh);
    window.addEventListener('load', refresh);
    // Rows painted later by page scripts (Codex cards, shelves) get the cue too.
    if (window.MutationObserver) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; refresh(); }, 120);
      }).observe(document.body, { childList: true, subtree: true });
    }
  })();
  // Bottom nav active section
  (function () {
    var p = location.pathname;
    var key = null;
    if (/\/(listen|radio)\//.test(p)) key = 'listen';
    else if (/\/news\//.test(p)) key = 'news';
    else if (/\/comics\//.test(p)) key = 'comics';
    else if (/books\.html/.test(p)) key = 'books';
    else if (/network\.html/.test(p)) key = 'network';
    // Quizzes has its own hub, so it no longer lights up Codex in the tab bar.
    else if (/quizzes\.html|\/quiz\//.test(p)) key = 'quizzes';
    else if (/codex|series-|\/dive\//.test(p)) key = 'codex';
    if (key) document.querySelectorAll('.mobile-bottom-nav a[data-nav-key]').forEach(function (a) {
      if (a.getAttribute('data-nav-key') === key) { a.classList.add('is-active'); a.setAttribute('aria-current', 'page'); }
    });
  })();
  // PWA
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(base + 'sw.js').catch(function () {});
    });
  }
})();

// PR 2 — one amber "Let the grid choose" die: brief roll on tap (skipped for reduced motion),
// and subtle marks on topics the reader has already opened (saved on this device only).
(function () {
  var READ_KEY = '21m-topics-read';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function topicKey(href) {
    try {
      var u = new URL(href, window.location.href);
      var m = u.pathname.match(/\/dive\/([^/]+)\/([^/]+)\.html$/i);
      return m ? (m[1] + '/' + m[2]).toLowerCase() : null;
    } catch (_) { return null; }
  }
  function loadRead() {
    try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]'); } catch (_) { return []; }
  }
  var here = topicKey(window.location.href);
  if (here) {
    var list = loadRead();
    if (list.indexOf(here) === -1) {
      list.push(here);
      if (list.length > 600) list = list.slice(-600);
      try { localStorage.setItem(READ_KEY, JSON.stringify(list)); } catch (_) {}
    }
  }

  function markRead(root) {
    var read = loadRead();
    if (!read.length) return;
    var set = {};
    read.forEach(function (k) { set[k] = true; });
    (root || document).querySelectorAll('a[href*="dive/"]').forEach(function (a) {
      if (a.closest('.topic-prev-next, .navbar, .mobile-menu, .site-footer, .breadcrumb, nav[aria-label="Breadcrumb"], .starter-path')) return;
      var k = topicKey(a.getAttribute('href'));
      if (!k || k === here) return;
      a.classList.toggle('is-read-topic', !!set[k]);
    });
  }
  var pending = null;
  function scheduleMark() {
    if (pending) return;
    pending = setTimeout(function () { pending = null; markRead(document); }, 120);
  }
  function startMarks() {
    markRead(document);
    if (window.MutationObserver) {
      new MutationObserver(scheduleMark).observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startMarks);
  else startMarks();

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('.js-random-topic');
    if (!el || reduce) return;
    el.classList.remove('is-rolling');
    void el.offsetWidth;
    el.classList.add('is-rolling');
  }, true);
  // Let the roll be seen before the next topic loads.
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('.js-random-topic');
    if (!el || reduce || ev.button) return;
    if (el.dataset.rolled === '1') { el.dataset.rolled = ''; return; }
    ev.preventDefault();
    ev.stopImmediatePropagation();
    el.dataset.rolled = '1';
    setTimeout(function () { el.click(); }, 300);
  }, true);
})();
