/**
 * Run the series page script (assets/js/topics.js) in Node and capture the
 * markup it paints, so the build can pre-render series-{id}.html with exactly
 * the header, filters and topic tree visitors see once JavaScript runs.
 * No DOM library needed: a tiny id-tracking element store slices innerHTML by
 * element id, which is all topics.js uses to fill the page.
 *
 *   const { renderSeriesPage } = require('./lib/topics-page-renderer');
 *   const { header, container } = renderSeriesPage('alice', { mobile: false });
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { markPortraitTiles } = require('./portrait-tiles');

const ROOT = path.join(__dirname, '..', '..');
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** Inner range [start, end) of the element with this id inside html, or null. */
function innerRangeById(html, id) {
  const re = new RegExp(`<([a-zA-Z][\\\w-]*)\\b[^>]*\\bid="${id.replace(/[^\\\w-]/g, '\\$&')}"`, 'g');
  const m = re.exec(html);
  if (!m) return null;
  const tag = m[1].toLowerCase();
  const openEnd = html.indexOf('>', m.index) + 1;
  if (VOID.has(tag) || html[openEnd - 2] === '/') return [openEnd, openEnd];
  const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = openEnd;
  let depth = 1;
  let t;
  while ((t = tagRe.exec(html))) {
    if (t[1] === '/') {
      depth -= 1;
      if (depth === 0) return [openEnd, t.index];
    } else if (!t[0].endsWith('/>')) {
      depth += 1;
    }
  }
  return [openEnd, html.length];
}

function createDom(sourceId) {
  const roots = {}; // id -> html string for top-level hosts present in the page
  const nodes = new Map();

  function locate(id) {
    if (roots[id] != null) return { root: id };
    for (const r of Object.keys(roots)) {
      const range = innerRangeById(roots[r], id);
      if (range) return { root: r, range };
    }
    return null;
  }

  function makeNode(id) {
    if (nodes.has(id)) return nodes.get(id);
    const el = {
      id,
      attrs: {},
      dataset: {},
      style: { setProperty() {}, removeProperty() {} },
      hidden: false,
      textContent: '',
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      get innerHTML() {
        const loc = locate(id);
        if (!loc) return '';
        if (loc.root === id) return roots[id];
        return roots[loc.root].slice(loc.range[0], loc.range[1]);
      },
      set innerHTML(v) {
        const loc = locate(id);
        if (false) console.error('set', id, !!loc, String(v).length);
        if (!loc) { roots[id] = String(v); return; }
        if (loc.root === id) { roots[id] = String(v); return; }
        const html = roots[loc.root];
        roots[loc.root] = html.slice(0, loc.range[0]) + String(v) + html.slice(loc.range[1]);
      },
      setAttribute(k, v) { el.attrs[k] = String(v); },
      getAttribute(k) { return k in el.attrs ? el.attrs[k] : null; },
      removeAttribute(k) { delete el.attrs[k]; },
      hasAttribute(k) { return k in el.attrs; },
      addEventListener() {},
      removeEventListener() {},
      querySelector(sel) { return queryWithin(id, sel)[0] || null; },
      querySelectorAll(sel) { return queryWithin(id, sel); },
      closest() { return null; },
      appendChild(c) {
        if (c && c.__html) el.innerHTML = el.innerHTML + c.__html;
        return c;
      },
      insertBefore(c) {
        if (c && c.__html) el.innerHTML = c.__html + el.innerHTML;
        return c;
      },
      remove() {},
      contains() { return false; },
      focus() {},
      getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; },
    };
    nodes.set(id, el);
    return el;
  }

  /** Very small selector support: #id, .class, [attr], tag, comma lists. */
  function queryWithin(scopeId, sel) {
    const scope = makeNode(scopeId);
    const html = scope.innerHTML;
    const out = [];
    for (const part of String(sel).split(',').map((s) => s.trim()).filter(Boolean)) {
      let re;
      let mm;
      if ((mm = /^#([\w-]+)$/.exec(part))) {
        const r = innerRangeById(html, mm[1]);
        if (r) out.push(makeNode(mm[1]));
      } else if ((mm = /^\[([\w-]+)(?:="?([^"]*)"?)?\]$/.exec(part))) {
        re = new RegExp(`<[a-zA-Z][^>]*\\s${mm[1]}(?:="([^"]*)")?[\\s>]`, 'g');
      } else if ((mm = /^\.([\w-]+)$/.exec(part))) {
        re = new RegExp(`<[a-zA-Z][^>]*\\sclass="[^"]*\\b${mm[1]}\\b[^"]*"`, 'g');
      } else if ((mm = /^([a-zA-Z][\w-]*)$/.exec(part))) {
        re = new RegExp(`<${mm[1]}\\b[^>]*>`, 'g');
      }
      if (re) {
        let t;
        while ((t = re.exec(html))) {
          out.push(fakeFromTag(t[0]));
        }
      }
    }
    return out;
  }

  function fakeFromTag(tagHtml) {
    const el = makeDetached();
    const attrRe = /([\w-]+)(?:="([^"]*)")?/g;
    let a;
    const body = tagHtml.replace(/^<[\w-]+/, '').replace(/\/?>$/, '');
    while ((a = attrRe.exec(body))) el.attrs[a[1]] = a[2] ?? '';
    return el;
  }

  function makeDetached() {
    const el = {
      attrs: {},
      dataset: {},
      style: { setProperty() {}, removeProperty() {} },
      hidden: false,
      innerHTML: '',
      textContent: '',
      __html: '',
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      setAttribute(k, v) { el.attrs[k] = String(v); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return k in el.attrs ? el.attrs[k] : null; },
      removeAttribute(k) { delete el.attrs[k]; },
      hasAttribute(k) { return k in el.attrs; },
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      closest() { return null; },
      appendChild(c) { return c; },
      insertBefore(c) { return c; },
      remove() {},
      contains() { return false; },
      focus() {},
      getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; },
    };
    return el;
  }

  // Hosts that exist in the static series page markup.
  roots['source-header'] = '';
  roots['topics-container'] = '';
  return { roots, makeNode, makeDetached, queryWithin };
}

function renderSeriesPage(sourceId, { mobile = false } = {}) {
  const dom = createDom(sourceId);
  const noop = () => {};
  const storage = { getItem: () => null, setItem: noop, removeItem: noop };
  let ready = null;
  const ctx = {
    console,
    URL, URLSearchParams, setTimeout, clearTimeout,
    location: { search: '', hash: '', pathname: `/series-${sourceId}.html`, origin: 'https://21stmemory.com', href: `https://21stmemory.com/series-${sourceId}.html` },
    navigator: { userAgent: 'node' },
    localStorage: storage,
    sessionStorage: storage,
    history: { replaceState: noop, pushState: noop, scrollRestoration: 'auto' },
    addEventListener: noop,
    removeEventListener: noop,
    matchMedia: (q) => ({ matches: mobile && /max-width/.test(q), addEventListener: noop, addListener: noop }),
    scrollTo: noop,
    requestAnimationFrame: (f) => f(),
    fetch: async (url) => {
      const u = String(url).replace(/^\.?\//, '').split('?')[0];
      const file = path.join(ROOT, u);
      if (u.startsWith('data/') && fs.existsSync(file)) {
        const text = fs.readFileSync(file, 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  const docEl = dom.makeDetached();
  docEl.getAttribute = (k) => (k === 'data-series-id' ? sourceId : null);
  ctx.document = {
    readyState: 'complete',
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') ready = fn; },
    removeEventListener: noop,
    querySelector: (sel) => dom.queryWithin('topics-container', sel)[0] || null,
    querySelectorAll: (sel) => {
      const a = dom.queryWithin('topics-container', sel);
      return a.length ? a : dom.queryWithin('source-header', sel);
    },
    getElementById: (id) => dom.makeNode(id),
    createElement: () => {
      const el = dom.makeDetached();
      // Serialize created buttons (tree toggle) so they land in the slot.
      Object.defineProperty(el, '__html', {
        get() {
          const attrs = Object.entries(el.attrs).map(([k, v]) => ` ${k}="${v}"`).join('');
          const cls = el.className ? ` class="${el.className}"` : '';
          return `<${el.tagName || 'div'}${cls}${attrs}>${el.textContent || ''}</${el.tagName || 'div'}>`;
        },
      });
      return el;
    },
    documentElement: docEl,
    head: dom.makeDetached(),
    body: dom.makeDetached(),
    title: '',
    activeElement: null,
  };
  const create = ctx.document.createElement;
  ctx.document.createElement = (tag) => { const el = create(); el.tagName = String(tag); return el; };
  vm.createContext(ctx);
  for (const file of ['icons.js', 'topics-utils.js', 'render-utils.js', 'shared.js', 'topics.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets', 'js', file), 'utf8'), ctx, { filename: file });
  }
  if (!ready) throw new Error('topics.js did not register DOMContentLoaded');
  return Promise.resolve(ready()).then(async () => {
    for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
    const header = dom.roots['source-header'];
    let container = dom.roots['topics-container'];
    // `section.hidden = false` is a property write the string DOM cannot see:
    // a main-root section that received content is shown by topics.js.
    container = container.replace(/<div id="topics-main-root-section" hidden>([\s\S]*?<\/div>\s*)<\/div>/, (m, inner) =>
      inner.trim() ? `<div id="topics-main-root-section">${inner}</div>` : `<div id="topics-main-root-section" hidden=""></div>`
    );
    // The Expand/Collapse all button is created with document.createElement and
    // reads live dataset state, so add the same button here from the markup.
    const cats = [...container.matchAll(/<div class="[^"]*topic-category-block[^"]*"[^>]*data-category-state="[^"]*"[^>]*>/g)];
    const groups = [...container.matchAll(/<div class="topic-section-group"[^>]*data-section-id="|<div class="topic-section-group"[^>]*data-expanded=/g)];
    const blocks = (container.match(/topic-category-block/g) || []).length;
    const sectionGroups = (container.match(/data-section-id=/g) || []).length;
    if (blocks + sectionGroups >= 6) {
      const catOpen = (container.match(/topic-category-block[^"]*"[^>]*data-expanded="true"|topic-category-block[^>]*data-expanded="true"/g) || []).length;
      // Collapsed categories hide their sections, so count only visible open items.
      let open = 0;
      let total = 0;
      const tokens = [...container.matchAll(/<div class="[^"]*(topic-category-block|topic-section-group)[^"]*"[^>]*>/g)];
      const catRanges = [];
      for (const t of tokens) {
        if (t[1] === 'topic-category-block') {
          const r = innerRangeById(container, /id="(category-[^"]+-body)"/.exec(container.slice(t.index))?.[1] || '__none__');
          catRanges.push({ start: t.index, end: r ? r[1] : t.index, open: /data-expanded="true"/.test(t[0]) });
        }
      }
      for (const t of tokens) {
        total += 1;
        const isOpen = /data-expanded="true"/.test(t[0]);
        if (!isOpen) continue;
        if (t[1] === 'topic-section-group') {
          const parent = catRanges.find((c) => t.index > c.start && t.index < c.end);
          if (parent && !parent.open) continue;
        }
        open += 1;
      }
      const mode = open > total / 2 ? 'collapse' : 'expand';
      const btn = `<button type="button" class="topic-control-btn topics-tree-toggle" data-tree-toggle-all aria-controls="topics-list" data-mode="${mode}">${mode === 'expand' ? 'Expand all' : 'Collapse all'}</button>\n            `;
      container = container.replace(
        /<div id="topics-tree-toggle-slot" class="topics-tree-toggle-slot" hidden>/,
        `<div id="topics-tree-toggle-slot" class="topics-tree-toggle-slot">${btn}`
      );
      void cats; void groups; void catOpen;
    }
    container = markPortraitTiles(container);
    return { header, container };
  });
}

module.exports = { renderSeriesPage };
