/**
 * Install a topic and/or quiz from scripts/payloads/{id}.{topic|quiz}.js
 *
 *   node scripts/install.js topic <source> <id>
 *   node scripts/install.js quiz  <source> <id>
 *   node scripts/install.js all   <source> <id>
 *
 * Rebuilds only this dive page (plus prev/next). A topic comic also rebuilds
 * that comic's reader page and the comics hub. Immersive audio also rebuilds
 * the Listen hub. Does not restamp dates on the rest of the archive.
 * Sitemap lastmod is patched for new/changed URLs only.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { applyTopic, refreshTopicIndex, knownSources } = require('./lib/topic-pipeline');
const { applyQuiz } = require('./lib/quiz-pipeline');
const { buildDives } = require('./build-static-dives');
const { buildQuizzesHub } = require('./build-quizzes-hub');
const { patchSitemap } = require('./generate-sitemap');
const { verifyInstall, printReport } = require('./lib/verify-install');

function runScript(script, args) {
  const result = spawnSync(process.execPath, [path.join(__dirname, script), ...args], {
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${script} exited ${result.status}`);
  }
}

function loadPayload(kind, id) {
  const payloadPath = path.join(__dirname, 'payloads', `${id}.${kind}.js`);
  let payload;
  try {
    payload = require(payloadPath);
  } catch (err) {
    throw new Error(`Missing payload ${payloadPath}: ${err.message}`);
  }
  return payload;
}

async function run(kind, source, id) {
  if (!['topic', 'quiz', 'all'].includes(kind)) {
    throw new Error('Kind must be topic, quiz, or all');
  }
  const allowed = knownSources();
  if (!allowed.includes(source) || !id) {
    throw new Error(`Usage: node scripts/install.js <topic|quiz|all> <${allowed.join('|')}> <id>`);
  }

  const doTopic = kind === 'topic' || kind === 'all';
  const doQuiz = kind === 'quiz' || kind === 'all';

  if (doTopic) {
    const payload = loadPayload('topic', id);
    if (payload.source && payload.source !== source) {
      throw new Error(`Payload source ${payload.source} != CLI ${source}`);
    }
    if (payload.id && payload.id !== id) {
      throw new Error(`Payload id ${payload.id} != CLI ${id}`);
    }
    payload.source = source;
    payload.id = id;
    await applyTopic(payload);
    refreshTopicIndex(source, id);
  }

  if (doQuiz) {
    const payload = loadPayload('quiz', id);
    if (payload.source && payload.source !== source) {
      throw new Error(`Payload source ${payload.source} != CLI ${source}`);
    }
    if (payload.id && payload.id !== id) {
      throw new Error(`Payload id ${payload.id} != CLI ${id}`);
    }
    payload.source = source;
    payload.id = id;
    applyQuiz(payload);
    refreshTopicIndex(source, id);
  }

  let comic = null;
  let immersive = null;
  let radio = null;
  let news = null;
  if (doTopic) {
    const topicFile = path.join(__dirname, '..', 'data', `${source}-topics`, `${id}.json`);
    if (fs.existsSync(topicFile)) {
      const topic = JSON.parse(fs.readFileSync(topicFile, 'utf8'));
      comic = topic.comic || null;
      immersive = topic.immersive_audio || null;
      radio = topic.old_time_radio || null;
      news = topic.news || null;
    }
    if (comic && comic.reader_href && comic.drive_file_id) {
      runScript('build-comic-reader.js', [`${source}/${id}`]);
      runScript('build-comics-hub.js', []);
    }
    if (immersive && immersive.embed_url) {
      runScript('build-listen-hub.js', []);
    }
    if (radio && radio.embed_url) {
      runScript('build-radio-hub.js', []);
    }
    if (news && news.embed_url) {
      runScript('build-news-hub.js', []);
    }
    if ((comic && comic.reader_href) || (immersive && immersive.embed_url) || (radio && radio.embed_url) || (news && news.embed_url)) {
      // og:url, share cards, JSON-LD and LCP priority for the pages just built.
      runScript('polish-seo.js', []);
    }
  }

  buildDives({ only: [{ source, id }] });
  if (doQuiz) buildQuizzesHub();

  const sitemapPaths = [`/dive/${source}/${id}.html`];
  if (doQuiz) sitemapPaths.push(`/quiz/${source}/${id}.html`);
  if (comic && comic.reader_href) {
    const href = comic.reader_href.startsWith('/') ? comic.reader_href : `/${comic.reader_href}`;
    sitemapPaths.push(href, '/comics/');
  }
  if (immersive && immersive.embed_url) sitemapPaths.push('/listen/');
  if (radio && radio.embed_url) sitemapPaths.push('/radio/');
  if (news && news.embed_url) sitemapPaths.push('/news/');
  patchSitemap(sitemapPaths);

  // Keep the pre-rendered hub/quiz HTML (static topic + quiz links) current.
  runScript('prerender-static.js', []);

  const result = verifyInstall({ source, id, kind });
  printReport(result);
  if (!result.ok) process.exit(1);
}

async function main() {
  const kind = process.argv[2];
  const source = process.argv[3];
  const id = process.argv[4];
  if (!kind || !source || !id) {
    console.error(`Usage: node scripts/install.js <topic|quiz|all> <${knownSources().join('|')}> <id>`);
    process.exit(1);
  }
  await run(kind, source, id);
}

main().catch((err) => {
  console.error(err && err.quizLintFailed ? err.message : err);
  process.exit(1);
});
