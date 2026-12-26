/**
 * Keep built quiz pages in step with data/quizzes/{source}/{id}.json without
 * regenerating the whole page (rebuild-quiz-html.js does that, but later build
 * steps add chrome/SEO that a full regenerate would duplicate).
 *
 * For every quiz/{source}/{id}.html this rewrites only:
 *   - the inline <script id="quiz-data"> JSON (so edits to quiz JSON ship), and
 *   - the <noscript> intro (title, description, question count, direct dive link).
 * The inline copy also gets `reportSection: {id, title}` per question — the
 * dive-page anchor that best explains it (quiz "Why" links there). The master
 * JSON in data/quizzes is not modified. Run after build-static-dives.js.
 * Idempotent; part of `npm run build`.
 *
 *   node scripts/sync-quiz-embeds.js
 */
const fs = require('fs');
const path = require('path');
const { ROOT, embedQuizJson } = require('./lib/quiz-pipeline');
const { reportSections, bestSection, decodeEntities } = require('./lib/report-sections');

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const unesc = (v) =>
  String(v ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const template = fs.readFileSync(path.join(ROOT, 'quiz', '_template.html'), 'utf8');
const NOSCRIPT_RE = /[ \t]*<noscript>[\s\S]*?<\/noscript>/;
const tplNoscript = template.match(NOSCRIPT_RE);
if (!tplNoscript || !tplNoscript[0].includes('quiz-noscript')) {
  throw new Error('quiz/_template.html: quiz <noscript> block not found');
}

function pageDescription(html, quiz, title) {
  const m = html.match(/<meta name="description" content="([^"]*)"/);
  const raw = m ? unesc(m[1]).replace(/\s*—\s*from the 21st Memory archive\.?\s*$/, '') : '';
  return raw || quiz.seoDescription || quiz.subtitle || `Interactive Living Truth Quiz on ${title}.`;
}

function main() {
  let changed = 0;
  let checked = 0;
  let linked = 0;
  let total = 0;
  const quizRoot = path.join(ROOT, 'data', 'quizzes');
  for (const source of fs.readdirSync(quizRoot)) {
    const dir = path.join(quizRoot, source);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const quiz = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      const topicId = quiz.topicId || quiz.id || name.replace(/\.json$/, '');
      const htmlPath = path.join(ROOT, 'quiz', source, `${topicId}.html`);
      if (!fs.existsSync(htmlPath)) continue;
      checked += 1;
      const before = fs.readFileSync(htmlPath, 'utf8');
      const title = quiz.title || quiz.topicTitle || topicId;
      const count = Array.isArray(quiz.questions) ? quiz.questions.length : quiz.totalQuestions || 25;
      const noscript = tplNoscript[0]
        .replace(/__TOPIC_TITLE__/g, () => esc(title))
        .replace(/__SEO_DESC__/g, () => esc(pageDescription(before, quiz, title)))
        .replace(/__QUESTION_COUNT__/g, () => String(count))
        .replace(/__SOURCE__/g, () => source)
        .replace(/__TOPIC_ID__/g, () => topicId);
      let after = before.replace(NOSCRIPT_RE, () => noscript);
      const divePath = path.join(ROOT, 'dive', source, `${topicId}.html`);
      const diveHtml = fs.existsSync(divePath) ? fs.readFileSync(divePath, 'utf8') : '';
      const sections = diveHtml ? reportSections(diveHtml) : [];
      // Section links already committed on the quiz page stay as they are while
      // they still point at a section that exists on the dive page and the
      // question itself has not changed. Only missing or broken links (and
      // questions whose text changed) get a freshly matched section, so a full
      // build never swaps a working "From the report" link for a different one.
      let previousQuestions = [];
      const prevMatch = before.match(/<script type="application\/json" id="quiz-data">([\s\S]*?)<\/script>/);
      if (prevMatch) {
        try { previousQuestions = JSON.parse(prevMatch[1]).questions || []; } catch (_) {}
      }
      const sameQuestion = (a, b) => !!a && !!b && a.question === b.question &&
        JSON.stringify(a.options || []) === JSON.stringify(b.options || []);
      const anchorExists = (id) => !!id && diveHtml.includes('id="' + id + '"');
      const embedded = {
        ...quiz,
        questions: (quiz.questions || []).map((q, qi) => {
          total += 1;
          const prev = previousQuestions[qi];
          if (sameQuestion(prev, q)) {
            if (prev.reportSection && anchorExists(prev.reportSection.id)) {
              linked += 1;
              return { ...q, reportSection: { ...prev.reportSection, title: decodeEntities(prev.reportSection.title) } };
            }
            if (!prev.reportSection && previousQuestions.length) {
              // The committed page deliberately has no link for this question
              // only if the page carries no section links at all; otherwise a
              // missing link is filled in below.
              const pageHasLinks = previousQuestions.some((pq) => pq && pq.reportSection);
              if (!pageHasLinks) return q;
            }
          }
          const hit = bestSection(q, sections);
          if (hit) linked += 1;
          return hit ? { ...q, reportSection: hit } : q;
        }),
      };
      after = after.replace(
        /(<script type="application\/json" id="quiz-data">)[\s\S]*?(<\/script>)/,
        (_, open, close) => `${open}${embedQuizJson(embedded)}${close}`
      );
      if (after !== before) {
        fs.writeFileSync(htmlPath, after, 'utf8');
        changed += 1;
      }
    }
  }
  console.log(`sync-quiz-embeds: ${changed} of ${checked} quiz pages updated; ${linked}/${total} questions linked to a report section`);
}

main();
