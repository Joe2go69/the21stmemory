---
name: add-topic
description: >
  Add or fill a Mega Breakdown (breakdown), Alice (alice), Revelations
  (revelations), Ascension (ascension), or Special Requests (special-requests)
  topic from a paste.
  Use when the user says "Add this topic", "follow add-topic", pastes a Grok Build
  topic template, or runs /add-topic. Do not explore other topics.
---

# Add topic

Do not grep the repo. Do not open other topics. Do not copy `scripts/update-*.js`.
Do not use Playwright, browser tools, or a local HTTP server.
`Verify passed` from the installer is the only check — this workflow is not browser-verified.

Allowed reads: this skill, `data/{source}-topics/{id}.json`, the user paste, images under `images/{source}/`.
Do not read `install.js` or pipeline files unless Verify fails.

If `{id}` is missing from `data/{source}-topics.json`, stop. Do not invent a parent.

## Steps

1. Source is `breakdown`, `alice`, `revelations`, `ascension`, or `special-requests`. `id` is kebab-case of the title (`Mind Weapons` → `mind-weapons`). Special Requests topics are top-level categories already listed in `data/special-requests-topics.json`. There is no essence root.
2. Write **data only** to `scripts/payloads/{id}.topic.js` (see schema). Keep the pasted report wording; only normalize required `##` headings and Key Terminology bullets. When the paste includes a comic image and a comic PDF, set `comic`. Keep an existing title, blurb, page count, and reader path when the paste does not replace them. Do not invent a blurb or a page count.
3. `node scripts/install.js topic {source} {id}`
   - If a matching `{id}.quiz.js` payload is also ready in this turn, run `node scripts/install.js all {source} {id}` instead (one rebuild).
4. If verify fails, fix the payload and rerun install. Do not rebuild the whole site.
5. Stop after `Verify passed`. Do not start a server, open the page, walk the UI, or launch `/review`. Do not run `node scripts/generate-image-variants.js` with no path, and do not run `npm run build`. Both refresh every infographic plate whose original no longer matches the manifest, including unrelated typo corrections. Do not `git checkout` `images/thumbs/infographics`. For this topic's new plate only, after install run `node scripts/generate-image-variants.js --only images/{source}/{file}.webp`, then `node scripts/build-static-dives.js --only {source}/{id}`.
6. Homepage "Recently added" reads `added` from `data/{source}-topics-index.json` through `data/latest.json`. The first publish of a placeholder stamps the current local time as a full ISO timestamp (`YYYY-MM-DDTHH:MM:SS±HH:MM`) on the catalog, and the installer copies that stamp onto the index. Later edits keep it. A topic with coming-soon children still belongs on the shelf. After install, confirm this topic is the first item in `data/latest.json` with that timestamp.

When asked to review, commit, and push after this install: do not launch the review skill. Confirm Verify passed, stage only this topic’s payload, data, images, dive, and sitemap files (neighbor dive rebuilds are expected), commit, and push if asked. Do not write long memory notes.

## Payload schema

`scripts/payloads/{id}.topic.js`:

```js
module.exports = {
  source: 'breakdown', // or 'alice', 'revelations', 'ascension', or 'special-requests'
  id: 'topic-id',
  title: 'Exact Title',
  description: 'One-sentence card deck.',
  images: {
    topic: { source: 'Exact File.webp', target: 'topic-id.webp' },
    pdfPreview: { source: 'Pdf_Preview.webp', target: 'pdf-preview.webp' },
    infographic: { source: 'The_Infographic.webp', target: 'the-infographic.webp' }
  },
  slide_deck_pdf_url: 'https://drive.google.com/file/d/.../view?usp=sharing',
  rumble_videos: [
    { title: 'Video title', embed_url: 'https://rumble.com/embed/...', description: 'Title — one-line summary.' }
  ],
  // Optional. Set when the paste includes a comic image and a comic PDF.
  // Title falls back to the existing comic, then to the image filename.
  // pages and blurb are omitted unless the paste or the existing comic has them.
  comic: {
    title: 'Comic Title',
    source: 'Comic_Image.webp',
    drive_url: 'https://drive.google.com/file/d/.../view?usp=sharing',
    pages: 12,
    blurb: 'Existing card blurb, or the blurb from the paste.'
  },
  report: `# Exact Title

## Overview
...

## Key Terminology
- **Term** — definition.

## Core Revelations
...

## Detailed Mechanics and Key Elements
### Subsection
...

## Broader Context and Interconnections
...

## Strategic Implications
...
`
};
```

Image `source` is the filename as dropped in `images/{source}/`. `target` is kebab-case `.webp`. On collision the runner appends `-2`. Never change another topic’s image fields (the runner refuses).

## Quality the runner still enforces

- Card compress q=80, max edge 1400; PDF q=82 full-res; infographic q=85 full-res
- Required report headings listed above; no `TODO`; `is_placeholder: false`
- Existing subtopics and `quiz` preserved. An existing `comic` is kept when the payload omits `comic`
- A payload `comic` writes the cover to `images/comics/{slug}-cover.webp`, saves `topic.comic`, rebuilds that reader page and the comics hub, and the dive renders the comic card from that field
- At least one Rumble video; every video must have a Rumble poster (missing posters fail install — rerun once Rumble's thumbnail is ready)
- PDF URL required
