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

function renderNavItem(link, className, basePath = '') {
  const isExternal = link.external || link.newTab || link.target === '_blank';
  const rawHref = resolveHref(link);
  const href = withBasePath(rawHref, basePath);
  const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
  const navKey = !isExternal ? dataNavValue(rawHref) : '';
  const dataNav = navKey ? ` data-nav="${navKey}"` : '';
  const title = link.title ? ` title="${link.title}" aria-label="${link.title}"` : '';
  const label = link.class && link.class.includes('js-random-topic')
    ? `<img src="${withBasePath('assets/images/random-die.svg', basePath)}" alt="" class="nav-die" width="21" height="21" decoding="async">`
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

function renderNavbar(navbarData, options = {}) {
  const basePath = options.basePath || '';
  const desktopLinksHTML = navbarData.links.map(link => renderNavItem(link, 'nav-link', basePath)).join('');
  const ctaHTML = navbarData.cta ? renderNavItem(navbarData.cta, 'nav-cta', basePath) : '';
  const allNavItems = navbarData.cta
    ? [...navbarData.links, navbarData.cta]
    : navbarData.links;
  const mobileLinksHTML = allNavItems.map(link => {
    const isCta = navbarData.cta && link.href === navbarData.cta.href;
    return renderNavItem(link, isCta ? 'nav-link nav-cta-mobile' : 'nav-link', basePath);
  }).join('');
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

  const qrPlate = (src, alt, width, height) =>
    src
      ? `<figure class="support-give-qr-wrap">
              <div class="support-give-qr">
                <img src="${src}" alt="${alt}" width="${width}" height="${height}" decoding="async" />
              </div>
              <figcaption class="support-give-qr__hint">Scan from another device</figcaption>
            </figure>`
      : '';

  const giveActions = (inner) =>
    `<div class="support-give-main">${inner}</div>`;

  const gofundmeMedia = cardMedia(gofundme?.image);
  const gofundmeQrSrc = gofundme?.qrImage ? withBasePath(gofundme.qrImage, basePath) : '';
  const gofundmeQr = qrPlate(
    gofundmeQrSrc,
    gofundme?.qrAlt || 'GoFundMe QR code for 21st Memory donations',
    528,
    528
  );
  const gofundmeQuiet = (gofundme?.quiet || '').trim()
    ? `<p class="support-give-quiet">${gofundme.quiet.trim()}</p>`
    : '';
  const gofundmeCard = gofundme
    ? `<article class="support-give-card memory-card static-card support-give-card--gofundme${gofundmeMedia ? ' has-media' : ''}${gofundmeQrSrc ? ' support-give-card--qr' : ''}">
            ${gofundmeMedia}
            <span class="support-give-icon support-give-icon--heart" aria-hidden="true">${SITE_ICON_SVGS.heart}</span>
            <span class="support-give-label">${gofundme.label || 'GoFundMe'}</span>
            <p class="support-give-desc">${gofundme.hint}</p>
            ${gofundmeQuiet}
            ${giveActions(`${gofundmeQr}
              <div class="support-give-actions">
                <a href="${gofundme.href}" target="_blank" rel="noopener noreferrer" class="btn-primary">
                  <span>${gofundme.buttonText || 'Give on GoFundMe'}</span>
                </a>
              </div>`)}
          </article>`
    : '';

  const paypalMedia = cardMedia(paypal?.image);
  const paypalQrSrc = paypal?.qrImage ? withBasePath(paypal.qrImage, basePath) : '';
  const paypalQr = qrPlate(
    paypalQrSrc,
    paypal?.qrAlt || 'PayPal QR code for 21st Memory donations',
    500,
    500
  );
  const paypalCard = paypal
    ? `<article class="support-give-card memory-card static-card support-give-card--paypal${paypalMedia ? ' has-media' : ''}${paypalQrSrc ? ' support-give-card--qr' : ''}">
            ${paypalMedia}
            <span class="support-give-icon support-give-icon--heart" aria-hidden="true">${SITE_ICON_SVGS.heart}</span>
            <span class="support-give-label">${paypal.label || 'PayPal'}</span>
            <p class="support-give-desc">${paypal.hint}</p>
            ${giveActions(`${paypalQr}
              <div class="support-give-actions">
                <a href="${paypal.href}" target="_blank" rel="noopener noreferrer" class="btn-primary">
                  <span>${paypal.buttonText || 'Give on PayPal'}</span>
                </a>
              </div>`)}
          </article>`
    : '';

  const starlinkMedia = cardMedia(starlink?.image);
  const starlinkQrSrc = starlink?.qrImage ? withBasePath(starlink.qrImage, basePath) : '';
  const starlinkQr = qrPlate(
    starlinkQrSrc,
    starlink?.qrAlt || 'Starlink referral QR code for 21st Memory',
    720,
    720
  );
  const starlinkCard = starlink
    ? `<article class="support-give-card memory-card static-card support-give-card--starlink${starlinkMedia ? ' has-media' : ''}${starlinkQrSrc ? ' support-give-card--qr' : ''}">
            ${starlinkMedia}
            <span class="support-give-icon support-give-icon--starlink" aria-hidden="true">${SITE_ICON_SVGS.satellite}</span>
            <span class="support-give-label-row"><span class="support-give-label">Starlink</span><span class="support-give-tag">Referral</span></span>
            <p class="support-give-desc">${starlink.hint}</p>
            ${giveActions(`${starlinkQr}
              <div class="support-give-actions">
                <a href="${starlink.href}" target="_blank" rel="sponsored noopener noreferrer" class="btn-primary">
                  <span>${starlink.buttonText || 'Use the referral link'}</span>
                </a>
              </div>`)}
          </article>`
    : '';

  const qrSrc = withBasePath(s.qrImage || 'assets/images/bitcoin-qr.png', basePath);
  const qrAlt = s.qrAlt || 'Bitcoin QR code for 21st Memory donations';
  const btcMedia = cardMedia(s.bitcoinImage);
  const btcCard = `<article class="support-give-card memory-card static-card support-give-card--btc support-give-card--qr${btcMedia ? ' has-media' : ''}">
            ${btcMedia}
            <span class="support-give-icon support-give-icon--btc" aria-hidden="true">${bitcoinIconSvg()}</span>
            <span class="support-give-label">Bitcoin</span>
            <p class="support-give-desc">${bitcoinHint}</p>
            ${giveActions(`${qrPlate(qrSrc, qrAlt, 592, 592)}
              <div class="support-give-actions">
                <code class="footer-support-address" id="btc-address" title="${btcAddress}">${btcDisplay}</code>
                <button type="button" class="btn-primary footer-support-copy" data-copy-target="btc-address" data-copy-text="${btcAddress}" aria-label="Copy address (Bitcoin)"><span>Copy address</span></button>
              </div>`)}
          </article>`;

  const muse = s.muse;
  const museMedia = cardMedia(muse?.image);
  const museQuiet = (muse?.quiet || '').trim()
    ? `<p class="support-give-quiet">${muse.quiet.trim()}</p>`
    : '';
  const museCard = muse
    ? `<article class="support-give-card memory-card static-card support-give-card--muse${museMedia ? ' has-media' : ''} support-give-card--qr">
            ${museMedia}
            <span class="support-give-icon support-give-icon--muse" aria-hidden="true">${SITE_ICON_SVGS.sparkle}</span>
            <span class="support-give-label-row"><span class="support-give-label">${muse.label || 'Muse'}</span><span class="support-give-tag">Referral</span></span>
            <p class="support-give-desc">${muse.desc}</p>
            ${museQuiet}
            ${giveActions(`<figure class="support-give-qr-wrap">
              <div class="support-give-code-plate">
                <code class="footer-support-address" id="muse-code" title="${muse.code}">${muse.code}</code>
                <button type="button" class="btn-primary footer-support-copy" data-copy-target="muse-code" data-copy-text="${muse.code}" aria-label="Copy code (Muse invite)"><span>Copy code</span></button>
              </div>
            </figure>
              <div class="support-give-actions">
                <div class="support-give-actions-stack">
                <a href="${muse.href}" target="_blank" rel="sponsored noopener noreferrer" class="btn-primary">
                  <span>${muse.buttonText || 'Join Muse'}</span>
                </a>
                </div>
              </div>`)}
          </article>`
    : '';

  const shopMedia = cardMedia(shop?.image);
  const shopQrSrc = shop?.qrImage ? withBasePath(shop.qrImage, basePath) : '';
  const shopQr = qrPlate(
    shopQrSrc,
    shop?.qrAlt || 'Shop QR code for the 21st Memory store',
    720,
    720
  );
  const shopCard = shop
    ? `<article class="support-give-card memory-card static-card support-give-card--shop${shopMedia ? ' has-media' : ''}${shopQrSrc ? ' support-give-card--qr' : ''}">
            ${shopMedia}
            <span class="support-give-icon support-give-icon--globe" aria-hidden="true">${SITE_ICON_SVGS.globe}</span>
            <span class="support-give-label">${shop.label || 'Shop'}</span>
            <p class="support-give-desc">${shop.hint}</p>
            ${giveActions(`${shopQr}
              <div class="support-give-actions">
                <a href="${shop.href}" target="_blank" rel="noopener noreferrer" class="btn-primary">
                  <span>${shop.buttonText || 'See the shop'}</span>
                </a>
              </div>`)}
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
