// Adds or refreshes the Previous / Next comic navigation on every comic reader page,
// without regenerating the rest of the page. Usage: node scripts/sync-comic-chain.js [--check]
const fs = require('fs');
const path = require('path');
const { listComicsInStoryOrder, renderComicChain } = require('./lib/comic-order');
const ROOT = path.join(__dirname, '..');
const check = process.argv.includes('--check');
const anchor = '<p class="text-xs text-mem-dim tracking-wide mt-4">Free archive · No religion · No finance · No gatekeeping</p>\n      </div>';
let stale = 0;
for (const c of listComicsInStoryOrder()) {
  const file = path.join(ROOT, c.readerHref);
  let html = fs.readFileSync(file, 'utf8');
  const chain = renderComicChain(c.readerHref, '../');
  const existing = /\n\s*<nav class="topic-prev-next comic-chain"[\s\S]*?<\/nav>/;
  let next;
  if (existing.test(html)) next = html.replace(existing, `\n      ${chain}`);
  else {
    if (!html.includes(anchor)) { console.error(`No insertion point in ${c.readerHref}`); process.exitCode = 1; continue; }
    next = html.replace(anchor, `${anchor}\n      ${chain}`);
  }
  if (next !== html) {
    stale++;
    if (!check) fs.writeFileSync(file, next, 'utf8');
  }
}
console.log(`${check ? 'stale' : 'updated'} comic readers: ${stale}`);
if (check && stale) process.exit(1);
