const fs = require('fs');
const path = require('path');

const SITE_ICON_SVGS = {
  /* Telegram paper-plane (footer "chat" key) */
  chat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>',
  x: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l11.733 16h4.267L8.267 4H4z"/><path d="M4 20l6.768-6.768m2.46-2.46L20 4"/></svg>',
  video: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m10 9 6 3-6 3z"/></svg>',
  /* Rumble: circular play mark — distinct from YouTube’s landscape screen */
  rumble: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.75v6.5L16.25 12 10 8.75z"/></svg>',
  youtube: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 6-3-6-3z"/></svg>',
  tiktok: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4h3a5 5 0 0 0 5 5"/></svg>',
  instagram: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>',
  facebook: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>',
  /* Threads: its mark is an @ — Lucide at-sign */
  threads: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/></svg>',
  /* Substack: three stacked bars */
  substack: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="3.4" rx="1"/><rect x="4" y="10.3" width="16" height="3.4" rx="1"/><rect x="4" y="15.6" width="16" height="3.4" rx="1"/></svg>',
  /* Pinterest: P in a circle */
  pinterest: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 17V7h3a3 3 0 0 1 0 6h-3"/></svg>',
  /* Reddit: minimal Snoo — round head, antenna, dot eyes, smile */
  reddit: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7"/><path d="M12 6.5V4"/><circle cx="12" cy="3" r="0.8"/><path d="M9.2 12.8h.01M14.8 12.8h.01"/><path d="M9 15.8c.9 1 1.9 1.5 3 1.5s2.1-.5 3-1.5"/></svg>',
  /* Spotify: circle with three sound arcs */
  spotify: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 10.3c2.7-.8 5.5-.6 8 .7"/><path d="M8.3 13.4c2.2-.6 4.5-.4 6.6.5"/><path d="M8.6 16.2c1.8-.5 3.7-.3 5.4.4"/></svg>',
  /* Sparkle: 4-point star (Muse card) */
  sparkle: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/></svg>',
  globe: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  heart: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  satellite: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4"/><circle cx="19" cy="5" r="2"/><path d="M15 15a6 6 0 0 1-6 6"/></svg>',
};

/** Official frosted-glass “21st” brand mark (relative to site root). */
const BRAND_MARK = 'images/21st-mark.webp';

function truncateMiddle(str, head = 10, tail = 6) {
  if (!str || str.length <= head + tail + 1) return str || '';
  return `${str.slice(0, head)}…${str.slice(-tail)}`;
}

function supportMessageParts(text, fallback) {
  if (Array.isArray(text)) {
    return text.map((part) => String(part || '').trim()).filter(Boolean);
  }
  if (typeof text === 'string' && text.trim()) return [text.trim()];
  return fallback;
}

function renderSupportNote(parts) {
  const lines = Array.isArray(parts) ? parts.filter(Boolean) : [];
  if (!lines.length) return '';
  if (lines.length === 1) {
    return `<p class="support-note">${lines[0]}</p>`;
  }
  const [thanks, ...sign] = lines;
  return `<div class="support-note">
        <p>${thanks}</p>
        <p class="support-note__sign">${sign.join('<br>')}</p>
      </div>`;
}

// Shared outbound URLs (e.g. the shop) live once in assets/data/site-links.json.
// A nav/footer link can use "hrefKey": "shop" instead of a literal "href".
const SITE_LINKS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'assets/data/site-links.json'), 'utf8')
);

function resolveHref(link) {
  if (!link.hrefKey) return link.href;
  const url = SITE_LINKS[link.hrefKey];
  if (!url) throw new Error(`site-links.json has no "${link.hrefKey}" (used by "${link.text}")`);
  return url;
}

function isExternalHref(href, explicit) {
  if (explicit) return true;
  return /^(https?:|mailto:)/i.test(href || '');
}

function bitcoinIconSvg() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 8.5h4.2a2 2 0 0 1 0 4H9.5zm0 4h4.6a2 2 0 0 1 0 4H9.5z"/><path d="M11 7v1.5M13 7v1.5M11 15.5V17M13 15.5V17"/></svg>';
}

function renderSiteIcon(name, extraClass = '') {
  const svg = SITE_ICON_SVGS[name];
  if (!svg) return '';
  const classes = ['card-icon', extraClass].filter(Boolean).join(' ');
  return `<span class="${classes}" aria-hidden="true">${svg}</span>`;
}

function navLinkClasses(link, baseClass) {
  const classes = [baseClass];
  if (link.primary) classes.push('nav-link--primary');
  if (link.class) classes.push(link.class);
  return classes.join(' ');
}

function withBasePath(url, basePath) {
  if (!basePath || !url) return url;
  if (/^(https?:|mailto:|#|\/\/|data:)/i.test(url)) return url;
  return `${basePath}${url}`;
}

function dataNavValue(href) {
  if (!href) return '';
  // Pure hash anchors (e.g. #support) → "-support"
  if (href.startsWith('#')) {
    return href.replace(/[^a-z0-9-]/gi, '-');
  }
  // Page + hash (e.g. index.html#oracle) → section id so it doesn't collide with Home
  const hashMatch = href.match(/#([a-z0-9_-]+)/i);
  if (hashMatch) return hashMatch[1].toLowerCase();
  // Plain page → basename without .html
  return href.replace(/\.html.*$/i, '').replace(/[^a-z0-9-]/gi, '-');
}

function renderNavItem(link, className, basePath = '', options = {}) {
  const isExternal = link.external || link.newTab || link.target === '_blank';
  const rawHref = resolveHref(link);
  const href = withBasePath(rawHref, basePath);
  const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
  const navKey = !isExternal ? dataNavValue(rawHref) : '';
  const dataNav = navKey ? ` data-nav="${navKey}"` : '';
  const title = link.title ? ` title="${link.title}" aria-label="${link.title}"` : '';
  const isDie = Boolean(link.class && link.class.includes('js-random-topic'));
  const label = isDie
    ? `<img src="${withBasePath('assets/images/random-die.svg', basePath)}" alt="" class="nav-die" width="21" height="21" decoding="async">`
      + (options.mobileLabel && link.mobileLabel ? `<span class="nav-die-label">${link.mobileLabel}</span>` : '')
    : link.text;
  return `<a href="${href}" class="${navLinkClasses(link, className)}"${dataNav}${attrs}${title}>${label}</a>`;
}

function renderBrandMark(basePath, options = {}) {
  const {
    className = 'brand-mark',
    width = 48,
    height = 48,
    lazy = false,
  } = options;
  const src = withBasePath(BRAND_MARK, basePath);
  const loading = lazy ? ' loading="lazy"' : '';
  return `<img src="${src}" alt="" class="${className}" width="${width}" height="${height}" decoding="async"${loading} />`;
}

// Grouped navigation (Dec 26 PR 1). Icons match the bottom tab bar stroke set.
const NAV_ICON_PATHS = {
  codex: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  quizzes: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="m9 13 2 2 4-4"/>',
  listen: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"/>',
  news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2V5Z"/><path d="M17 8h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2"/><path d="M7 9h7M7 13h7M7 17h4"/>',
  comics: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/>',
  books: '<path d="M12 6c-1.5-1.5-4-2-8-2v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2V4c-4 0-6.5.5-8 2Z"/><path d="M12 6v14"/>',
  source: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
  support: '<path d="M12 20.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.8a4.2 4.2 0 0 1 7.5 2.7c0 5.4-7.5 10-7.5 10Z"/>',
  oracle: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>',
};

function navIconSvg(key) {
  const paths = NAV_ICON_PATHS[key];
  if (!paths) return '';
  return `<svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}

function navIconKey(link) {
  const href = resolveHref(link) || '';
  if (link.external || /^https?:/i.test(href)) return 'oracle';
  return dataNavValue(href).replace(/-+$/, '');
}

const NAV_CHEVRON = '<svg class="nav-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
const NAV_EXT = '<span class="nav-ext" aria-hidden="true">&#8599;</span><span class="sr-only"> (opens in a new tab)</span>';

function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Grouped link used by the phone/tablet panel and the desktop dropdowns. */
function renderGroupedNavLink(link, className, basePath, options = {}) {
  const isExternal = link.external || link.newTab || link.target === '_blank' || /^(https?:|mailto:)/i.test(resolveHref(link) || '');
  const rawHref = resolveHref(link);
  const href = withBasePath(rawHref, basePath);
  const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
  const navKey = !isExternal ? dataNavValue(rawHref) : '';
  const dataNav = navKey ? ` data-nav="${navKey}"` : '';
  const title = isExternal ? ' title="Opens in a new tab"' : '';
  const icon = navIconSvg(navIconKey(link));
  const text = options.shortOracle && isExternal ? 'Oracle' : link.text;
  return `<a href="${href}" class="${navLinkClasses(link, className)}"${dataNav}${attrs}${title}>${icon}<span class="nav-label">${text}</span>${isExternal ? NAV_EXT : ''}</a>`;
}

function renderNavbar(navbarData, options = {}) {
  const basePath = options.basePath || '';
  const mobileSource = Array.isArray(navbarData.mobileLinks) && navbarData.mobileLinks.length
    ? navbarData.mobileLinks
    : navbarData.links;
  const groups = Array.isArray(navbarData.menuGroups) ? navbarData.menuGroups : [];
  const byHref = new Map();
  for (const link of [...navbarData.links, ...mobileSource]) {
    const key = resolveHref(link);
    if (!byHref.has(key) || link.mobileLabel) byHref.set(key, { ...(byHref.get(key) || {}), ...link });
  }
  const dieLink = mobileSource.find(l => l.class && l.class.includes('js-random-topic'))
    || navbarData.links.find(l => l.class && l.class.includes('js-random-topic'));
  const grouped = new Set(groups.flatMap(g => g.items));

  // Desktop: one compact dropdown per group, then the die and Start here.
  let desktopLinksHTML;
  if (groups.length) {
    desktopLinksHTML = groups.map((group, i) => {
      const id = `nav-group-${i + 1}`;
      const items = group.items.map(h => byHref.get(h)).filter(Boolean)
        .map(link => renderGroupedNavLink(link, 'nav-link nav-drop-link', basePath)).join('');
      return `<div class="nav-group">
              <button type="button" class="nav-link nav-group-btn" aria-expanded="false" aria-controls="${id}">${escapeAttr(group.label)}${NAV_CHEVRON}</button>
              <div class="nav-drop" id="${id}">${items}</div>
            </div>`;
    }).join('');
    // Any desktop link not placed in a group stays in the bar (nothing is dropped).
    desktopLinksHTML += navbarData.links
      .filter(l => !grouped.has(resolveHref(l)) && l !== dieLink && !(l.class && l.class.includes('js-random-topic')))
      .map(link => renderNavItem(link, 'nav-link', basePath)).join('');
    if (dieLink) {
      const d = navbarData.links.find(l => l.class && l.class.includes('js-random-topic')) || dieLink;
      desktopLinksHTML += renderNavItem(d, 'nav-link', basePath);
    }
  } else {
    desktopLinksHTML = navbarData.links.map(link => renderNavItem(link, 'nav-link', basePath)).join('');
  }
  const ctaHTML = navbarData.cta ? renderNavItem(navbarData.cta, 'nav-cta', basePath) : '';

  // Phone + tablet panel: Start here + Let the grid choose on top, then groups.
  let mobileLinksHTML;
  if (groups.length) {
    const dieHTML = dieLink
      ? `<a href="${withBasePath(resolveHref(dieLink), basePath)}" class="nav-link menu-pill menu-pill--die js-random-topic" data-nav="-random" title="${escapeAttr(dieLink.mobileLabel || dieLink.title || 'Let the grid choose')}" aria-label="${escapeAttr(dieLink.mobileLabel || dieLink.title || 'Let the grid choose')}"><img src="${withBasePath('assets/images/random-die.svg', basePath)}" alt="" class="nav-die" width="21" height="21" decoding="async"><span class="nav-die-label">${dieLink.mobileLabel || 'Let the grid choose'}</span></a>`
      : '';
    const ctaMobile = navbarData.cta
      ? `<a href="${withBasePath(navbarData.cta.href, basePath)}" class="nav-link nav-cta-mobile menu-pill menu-pill--start" data-nav="${dataNavValue(navbarData.cta.href)}">${navbarData.cta.text}<span class="menu-pill-arrow" aria-hidden="true">&rarr;</span></a>`
      : '';
    const placed = new Set();
    const groupsHTML = groups.map((group, i) => {
      const links = group.items.map(h => byHref.get(h)).filter(Boolean);
      links.forEach(l => placed.add(resolveHref(l)));
      const quiet = i === groups.length - 1;
      const cls = quiet ? 'menu-list menu-list--quiet' : (links.length === 3 ? 'menu-list menu-list--tiles menu-list--three' : links.length === 2 && i > 0 ? 'menu-list menu-list--tiles' : 'menu-list');
      const items = links.map(link => renderGroupedNavLink(link, quiet ? 'nav-link menu-quiet-link' : 'nav-link menu-item', basePath, { shortOracle: quiet })).join('');
      return `<div class="menu-group" role="group" aria-labelledby="menu-group-${i + 1}">
          <p class="menu-group-label" id="menu-group-${i + 1}">${escapeAttr(group.label)}</p>
          <div class="${cls}">${items}</div>
        </div>`;
    }).join('');
    // Anything in the old phone list that no group covers is kept at the end.
    const leftovers = mobileSource.filter(l => l !== dieLink && !(l.class && l.class.includes('js-random-topic')) && !placed.has(resolveHref(l)));
    const leftoverHTML = leftovers.length
      ? `<div class="menu-group"><div class="menu-list">${leftovers.map(l => renderGroupedNavLink(l, 'nav-link menu-item', basePath)).join('')}</div></div>`
      : '';
    mobileLinksHTML = `<div class="menu-lead">${dieHTML}${ctaMobile}</div>${groupsHTML}${leftoverHTML}`;
  } else {
    const allNavItems = navbarData.cta ? [...mobileSource, navbarData.cta] : mobileSource;
    mobileLinksHTML = allNavItems.map(link => {
      const isCta = navbarData.cta && link.href === navbarData.cta.href;
      return renderNavItem(link, isCta ? 'nav-link nav-cta-mobile' : 'nav-link', basePath, { mobileLabel: true });
    }).join('');
  }
  const logoHref = withBasePath(navbarData.logo.href, basePath);
  const markHTML = renderBrandMark(basePath, {
    className: 'nav-logo-mark-img',
    width: 48,
    height: 48,
    lazy: false,
  });

  // Accessible name starts with the visible text (WCAG 2.5.3 Label in Name).
  const logoLabel = `21st Memory ${navbarData.logo.subtitle}, home`;
  return `<nav class="navbar">
      <div class="nav-container">
        <div class="nav-content">
          <a href="${logoHref}" class="nav-logo" aria-label="${logoLabel}">
            <span class="nav-logo-mark" aria-hidden="true">
              ${markHTML}
            </span>
            <span class="nav-logo-copy">
              <span class="nav-logo-text">${navbarData.logo.text}</span>
              <span class="nav-logo-subtitle">${navbarData.logo.subtitle}</span>
            </span>
          </a>
          <div class="nav-links">
            ${desktopLinksHTML}
            ${ctaHTML}
          </div>
          <button type="button" class="nav-search-btn" data-site-search aria-label="Search topics" aria-haspopup="dialog">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke-width="2"/><path stroke-linecap="round" stroke-width="2" d="m20 20-3.5-3.5"/></svg>
          </button>
          <button id="mobile-menu-btn" class="mobile-menu-btn" aria-label="Toggle mobile menu" aria-expanded="false" aria-controls="mobile-menu">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>
      <div id="mobile-menu" class="mobile-menu">
        ${mobileLinksHTML}
      </div>
    </nav>`;
}

function renderSupportCta(footerData, basePath = '') {
  const cta = footerData.support?.cta;
  if (!cta) return '';
  const href = withBasePath(cta.href || 'support.html', basePath);
  const text = cta.text || 'This archive is free';
  const linkText = cta.linkText || 'Support the work →';
  return `<p class="footer-support-cta">
            <span class="footer-support-cta__text">${text}</span>
            <span class="footer-support-cta__dot" aria-hidden="true">·</span>
            <a href="${href}" class="text-link footer-support-cta__link">${linkText}</a>
          </p>`;
}

function supportWayLinks(item, basePath) {
  const links = Array.isArray(item.links) && item.links.length
    ? item.links
    : item.href
      ? [{ text: item.linkText || item.link || item.title, href: item.href, external: item.external }]
      : [];
  if (!links.length) return '';
  const parts = links.map((link) => {
    if (link.action === 'share') {
      // Native share sheet on phones; copy-link fallback elsewhere (shared.js initSupportShare)
      const shareUrl = link.shareUrl || 'https://21stmemory.com/codex.html';
      const shareTitle = link.shareTitle || '21st Memory Codex';
      const shareText = link.shareText ? ` data-share-text="${link.shareText}"` : '';
      return `<button type="button" class="text-link support-way__link support-way__share" data-support-share data-share-url="${shareUrl}" data-share-title="${shareTitle}"${shareText}>${link.text || 'Share'}</button>`;
    }
    const rawHref = link.href || '#';
    const href = withBasePath(rawHref, basePath);
    const external = isExternalHref(rawHref, link.external);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    const text = link.text || link.label || rawHref;
    return `<a href="${href}" class="text-link support-way__link"${attrs}>${text}</a>`;
  });
  return `<p class="support-way__links">${parts.join('<span class="support-way__dot" aria-hidden="true"> · </span>')}</p>`;
}

function renderSupportPage(footerData, options = {}) {
  const basePath = options.basePath || '';
  const s = footerData.support || {};
  const heading = s.heading || 'Everything here is yours to use';
  const eyebrow = (s.eyebrow || '').trim();
  const resolver = (s.resolver || '').trim();
  const noteParts = supportMessageParts(s.note, ['Thank you for being here.']);
  const messages = supportMessageParts(s.message, [
    'Every video, report, summary, quiz, infographic, and slide deck on 21st Memory is open to watch and share. Download the files from <a href="https://t.me/The_21st_Memory" class="text-link" target="_blank" rel="noopener noreferrer">Telegram</a>. Nothing is locked, and support never unlocks anything.',
    'The source material comes from the original Thalon Thor / Christian21 transmissions. The work here is organizing and presenting that material in clearer formats using AI tools, then pointing back to the originals.',
    'Those tools, along with internet and power, have ongoing costs. A gift is optional. It helps cover them so new material can keep being made.',
    '<strong>Where support goes:</strong> power, internet, and the AI subscriptions used to make the videos and pages. That’s it. If those aren’t covered, new material slows.',
  ]);
  const fundsLabel = s.fundsLabel || 'Ways to support';
  const giveLabel = s.giveLabel || 'Ways to give';
  const funds = Array.isArray(s.funds) ? s.funds : [];
  const gofundme = s.gofundme;
  const paypal = s.paypal;
  const starlink = s.starlink;
  const shop = s.shop;
  const btcAddress = s.bitcoinAddress || '';
  const btcDisplay = truncateMiddle(btcAddress, 12, 8);
  const bitcoinHint = s.bitcoinHint || 'Direct. No platform in the middle.';

  const storyHTML = messages.length
    ? `<div class="support-story">
        ${messages.map((para) => `<p>${para}</p>`).join('\n        ')}
      </div>`
    : '';

  const cardMedia = (src) => {
    if (!src) return '';
    const full = withBasePath(src, basePath);
    const sized = /^(.*)\.webp$/.exec(src);
    const known = sized && /(?:codex-banner|oracle-banner|about|shop-banner|featured-transmissions-banner|alice-codex-card|breakdown-codex-card|ascension-codex-card|revelations-codex-card)\.webp$/.test(src);
    const img = known
      ? `<img src="${withBasePath(`${sized[1]}-960.webp`, basePath)}" srcset="${withBasePath(`${sized[1]}-640.webp`, basePath)} 640w, ${withBasePath(`${sized[1]}-960.webp`, basePath)} 960w" sizes="(max-width: 720px) 100vw, 380px" alt="" class="support-card-media__img" width="960" height="523" loading="lazy" decoding="async" />`
      : `<img src="${full}" alt="" class="support-card-media__img" width="960" height="540" loading="lazy" decoding="async" />`;
    return `<span class="support-card-media" aria-hidden="true">
            ${img}
            <span class="support-card-media__scrim"></span>
          </span>`;
  };

  const fundsHTML = funds
    .map((item) => {
      if (!item || typeof item !== 'object') return '';
      const title = item.title || item.label || '';
      const desc = item.desc || item.description || '';
      const media = cardMedia(item.image);
      return `<li>
          <article class="support-way memory-card static-card${media ? ' has-media' : ''}">
            ${media}
            <h3 class="support-way__title">${title}</h3>
            ${desc ? `<p class="support-way__desc">${desc}</p>` : ''}
            ${supportWayLinks(item, basePath)}
          </article>
        </li>`;
    })
    .join('');

  const qrPlate = (src, alt) =>
    src
      ? `<div class="support-give-qr">
                <img src="${src}" alt="${alt}" width="640" height="640" decoding="async" />
              </div>`
      : '';

  const giveHead = (iconCls, iconSvg, label, tag) => `<div class="support-give-head">
            <span class="support-give-icon ${iconCls}" aria-hidden="true">${iconSvg}</span>
            <span class="support-give-label-row"><span class="support-give-label">${label}</span>${tag ? `<span class="support-give-tag">${tag}</span>` : ''}</span>
          </div>`;

  const qrActions = (href, rel, buttonText) => `<div class="support-give-actions">
                <a href="${href}" target="_blank" rel="${rel}" class="btn-primary">
                  <span>${buttonText}</span>
                </a>
                <p class="support-give-scan">or scan with your phone</p>
              </div>`;

  const qrMain = (qr, actions) => `<div class="support-give-main">
            <div class="support-give-qrrow">
              ${qr}
              ${actions}
            </div>
          </div>`;

  const gofundmeQrSrc = gofundme?.qrImage ? withBasePath(gofundme.qrImage, basePath) : '';
  const gofundmeQuiet = (gofundme?.quiet || '').trim()
    ? `<p class="support-give-quiet">${gofundme.quiet.trim()}</p>`
    : '';
  const gofundmeCard = gofundme
    ? `<article class="support-give-card support-give-card--gofundme">
            ${giveHead('support-give-icon--heart', SITE_ICON_SVGS.heart, gofundme.label || 'GoFundMe')}
            <p class="support-give-desc">${gofundme.hint}</p>
            ${gofundmeQuiet}
            ${qrMain(
              qrPlate(gofundmeQrSrc, gofundme?.qrAlt || 'GoFundMe QR code for 21st Memory donations'),
              qrActions(gofundme.href, 'noopener noreferrer', gofundme.buttonText || 'Give on GoFundMe')
            )}
          </article>`
    : '';

  const paypalQrSrc = paypal?.qrImage ? withBasePath(paypal.qrImage, basePath) : '';
  const paypalCard = paypal
    ? `<article class="support-give-card support-give-card--paypal">
            ${giveHead('support-give-icon--heart', SITE_ICON_SVGS.heart, paypal.label || 'PayPal')}
            <p class="support-give-desc">${paypal.hint}</p>
            ${qrMain(
              qrPlate(paypalQrSrc, paypal?.qrAlt || 'PayPal QR code for 21st Memory donations'),
              qrActions(paypal.href, 'noopener noreferrer', paypal.buttonText || 'Give on PayPal')
            )}
          </article>`
    : '';

  const starlinkQrSrc = starlink?.qrImage ? withBasePath(starlink.qrImage, basePath) : '';
  const starlinkCard = starlink
    ? `<article class="support-give-card support-give-card--starlink">
            ${giveHead('support-give-icon--starlink', SITE_ICON_SVGS.satellite, 'Starlink', 'Referral')}
            <p class="support-give-desc">${starlink.hint}</p>
            ${qrMain(
              qrPlate(starlinkQrSrc, starlink?.qrAlt || 'Starlink referral QR code for 21st Memory'),
              qrActions(starlink.href, 'sponsored noopener noreferrer', starlink.buttonText || 'Use the referral link')
            )}
          </article>`
    : '';

  const qrSrc = withBasePath(s.qrImage || 'assets/images/bitcoin-qr.png', basePath);
  const qrAlt = s.qrAlt || 'Bitcoin QR code for 21st Memory donations';
  const btcCard = `<article class="support-give-card support-give-card--btc">
            ${giveHead('support-give-icon--btc', bitcoinIconSvg(), 'Bitcoin')}
            <p class="support-give-desc">${bitcoinHint}</p>
            <div class="support-give-main">
              <div class="support-give-plate">
                <code class="footer-support-address" id="btc-address" title="${btcAddress}">${btcDisplay}</code>
                <button type="button" class="support-give-copy footer-support-copy" data-copy-target="btc-address" data-copy-text="${btcAddress}" aria-label="Copy address (Bitcoin)"><span>Copy</span></button>
              </div>
              <div class="support-give-qrrow">
                ${qrPlate(qrSrc, qrAlt)}
                <p class="support-give-scan support-give-scan--side">Scan with a wallet app to send to this address.</p>
              </div>
            </div>
          </article>`;

  const muse = s.muse;
  const museQuiet = (muse?.quiet || '').trim()
    ? `<p class="support-give-quiet">${muse.quiet.trim()}</p>`
    : '';
  const museCard = muse
    ? `<article class="support-give-card support-give-card--muse">
            ${giveHead('support-give-icon--muse', SITE_ICON_SVGS.sparkle, muse.label || 'Muse', 'Referral')}
            <p class="support-give-desc">${muse.desc}</p>
            ${museQuiet}
            <div class="support-give-main">
              <div class="support-give-plate">
                <code class="footer-support-address" id="muse-code" title="${muse.code}">${muse.code}</code>
                <button type="button" class="support-give-copy footer-support-copy" data-copy-target="muse-code" data-copy-text="${muse.code}" aria-label="Copy code (Muse invite)"><span>Copy</span></button>
              </div>
              <div class="support-give-actions">
                <a href="${muse.href}" target="_blank" rel="sponsored noopener noreferrer" class="btn-primary">
                  <span>${muse.buttonText || 'Join Muse'}</span>
                </a>
              </div>
            </div>
          </article>`
    : '';

  const shopQrSrc = shop?.qrImage ? withBasePath(shop.qrImage, basePath) : '';
  const shopCard = shop
    ? `<article class="support-give-card support-give-card--shop">
            ${giveHead('support-give-icon--globe', SITE_ICON_SVGS.globe, shop.label || 'Shop')}
            <p class="support-give-desc">${shop.hint}</p>
            ${qrMain(
              qrPlate(shopQrSrc, shop?.qrAlt || 'Shop QR code for the 21st Memory store'),
              qrActions(shop.href, 'noopener noreferrer', shop.buttonText || 'See the shop')
            )}
          </article>`
    : '';

  const resolverHTML = resolver
    ? `\n        <p class="support-resolver" role="note">${resolver}</p>`
    : '';

  return `    <header class="page-hero page-hero--interior max-w-3xl mx-auto px-6 text-center" id="support">
        ${eyebrow ? `<p class="page-hero-eyebrow">${eyebrow}</p>` : ''}
        <h1 class="page-hero-title page-hero-title--page font-semibold tracking-tighter leading-none mb-5">${heading}</h1>${resolverHTML}
        ${storyHTML}
    </header>
    <div class="max-w-6xl mx-auto px-6 page-shell page-shell--after-hero pb-16">
      <section class="support-ways-section" aria-labelledby="support-ways-heading">
        <h2 class="section-eyebrow mb-5" id="support-ways-heading">${fundsLabel}</h2>
        <ul class="support-ways">
        ${fundsHTML}
        </ul>
      </section>
      <section id="give" class="support-give home-section-anchor" aria-labelledby="give-heading">
        <h2 class="section-eyebrow mb-5" id="give-heading">${giveLabel}</h2>
        <div class="support-give-grid">
          ${gofundmeCard}
          ${paypalCard}
          ${starlinkCard}
          ${btcCard}
          ${museCard}
          ${shopCard}
        </div>
        <p class="support-give-referral-note">Starlink and Muse are referral links; we both get a credit.</p>
        ${renderSupportNote(noteParts)}
      </section>
    </div>`;
}

function renderFooter(footerData, options = {}) {
  const basePath = options.basePath || '';
  const homeHref = withBasePath('index.html', basePath);
  const brandSubtitle = footerData.brand?.subtitle || 'Living Archive';
  const quickLinksHTML = footerData.quickLinks
    ? footerData.quickLinks.map(link => {
        const href = resolveHref(link);
        const attrs = isExternalHref(href, link.external) ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${withBasePath(href, basePath)}" class="footer-link"${attrs}>${link.text}</a>`;
      }).join('')
    : '';

  const socialsHTML = footerData.socials
    ? footerData.socials.map(social => {
        const iconHTML = renderSiteIcon(social.icon, 'card-icon-sm');
        const label = social.name || 'Social';
        return `<a href="${social.href}" target="_blank" rel="noopener noreferrer" class="footer-social footer-social--icon" title="${label}" aria-label="${label}">
      ${iconHTML}<span class="footer-social-label">${label}</span>
    </a>`;
      }).join('')
    : '';

  const supportCtaHTML = renderSupportCta(footerData, basePath);

  // Small muted line under Explore (next to the Shop link). Reuses the
  // existing footer-brand-desc style; footer-shop-note is a hook only.
  const shopNoteHTML = footerData.shopNote
    ? `\n            <p class="footer-brand-desc footer-shop-note">${footerData.shopNote}</p>`
    : '';

  const copyrightHTML = footerData.copyright
    ? `<p class="footer-copyright">${footerData.copyright}</p>`
    : '';

  const markHTML = renderBrandMark(basePath, {
    className: 'footer-brand-mark',
    width: 56,
    height: 56,
    lazy: true,
  });

  return `<footer class="site-footer">
      <div class="footer-inner max-w-6xl mx-auto px-6">
        <div class="footer-main">
          <div class="footer-brand">
            <div class="footer-brand-row">
              <span class="footer-brand-mark-wrap" aria-hidden="true">${markHTML}</span>
              <a href="${homeHref}" class="footer-brand-link" aria-label="21st Memory ${brandSubtitle}, home">
                <span class="footer-brand-copy">
                  <span class="footer-brand-name">${footerData.brand.name}</span>
                  <span class="footer-brand-subtitle">${brandSubtitle}</span>
                </span>
              </a>
            </div>
            <p class="footer-brand-desc">${footerData.brand.description}</p>
          </div>
          <div class="footer-col footer-col--links">
            <div class="footer-heading">Explore</div>
            <div class="footer-link-list">
              ${quickLinksHTML}
            </div>${shopNoteHTML}
          </div>
          <div class="footer-col footer-col--connect">
            <div class="footer-heading">Connect</div>
            <div class="footer-social-row">
              ${socialsHTML}
            </div>
          </div>
        </div>
        <div class="footer-bottom">
          ${supportCtaHTML}
          <p class="footer-tagline">${footerData.tagline}</p>
          <div class="footer-bottom-bar">
            ${copyrightHTML}
            <p class="footer-bottom-principles">${footerData.principle}</p>
          </div>
        </div>
      </div>
    <nav class="mobile-bottom-nav" aria-label="Quick navigation">
      <a href="${withBasePath('codex.html', basePath)}" data-nav-key="codex"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>Codex</a>
      <a href="${withBasePath('listen/', basePath)}" data-nav-key="listen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/></svg>Listen</a>
      <a href="${withBasePath('news/', basePath)}" data-nav-key="news"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h13v14H6a2 2 0 0 1-2-2V5Z"/><path d="M17 8h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2"/><path d="M7 9h7M7 13h7M7 17h4"/></svg>News</a>
      <a href="${withBasePath('books.html', basePath)}" data-nav-key="books"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-1.5-1.5-4-2-8-2v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2V4c-4 0-6.5.5-8 2Z"/><path d="M12 6v14"/></svg>Books</a>
      <a href="${withBasePath('comics/', basePath)}" data-nav-key="comics"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>Comics</a>
    </nav>
    <div class="site-search" data-site-search-overlay hidden role="dialog" aria-modal="true" aria-label="Search topics">
      <div class="site-search__panel">
        <div class="site-search__bar">
          <input type="search" class="site-search__input" data-site-search-input placeholder="Search all topics…" autocomplete="off" aria-label="Search all topics">
          <button type="button" class="site-search__close" data-site-search-close aria-label="Close search">✕</button>
        </div>
        <div class="site-search__results" data-site-search-results></div>
      </div>
    </div>
    </footer>`;
}

module.exports = { renderNavbar, renderFooter, renderSupportPage, BRAND_MARK };
