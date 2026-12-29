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

Joe also publishes this site with Muse, to the same `origin/main`. This checkout is often behind the live site. Before writing the payload, `git fetch origin main`. If local main is behind and the incoming files do not overlap dirty files, `git pull --ff-only origin main`. If they overlap, stop and name the files. Do not reset the checkout, stash site files, or restore a page to drop Muse's version.

## Steps

1. Source is `breakdown`, `alice`, `revelations`, `ascension`, or `special-requests`. `id` is kebab-case of the title (`Mind Weapons` → `mind-weapons`). Special Requests topics are top-level categories already listed in `data/special-requests-topics.json`. There is no essence root.
2. Write **data only** to `scripts/payloads/{id}.topic.js` (see schema). Keep the pasted report wording; only normalize required `##` headings and Key Terminology bullets. When the paste includes a comic image and a comic PDF, set `comic` with `pages` and `blurb`. Count the pages from that PDF. Do not guess the count. Use the paste's comic description as the blurb when it is given; otherwise write one or two sentences in the same shape as the other comic cards: who is in the scene and what they notice, taken from the comic. The dive card shows "A 21st Memory Comic — N pages" plus that blurb. The comics hub shows "Series · N pages". Keep an existing title, blurb, page count, and reader path when the paste does not replace them. When the paste includes immersive audio, set `immersive_audio` with `title`, `embed_url`, and `blurb` (the paste description). Do not listen to the audio to write the blurb. The installer fills duration, the watch URL, and the cover from Rumble when the paste omits them, writes the Listen card on the dive, and rebuilds the Listen hub. Omit `immersive_audio` to keep an existing one. When the paste includes Old Time Radio, set `old_time_radio` with `title`, `embed_url`, and `blurb` (the paste description). Do not listen to the episode to write the blurb. The installer fills duration, the watch URL, and the cover from Rumble when the paste omits them, writes the Radio card on the dive, and rebuilds the Radio hub. An episode already on the hub with the same embed is updated and linked to this topic, not copied. Omit `old_time_radio` to keep an existing one. When the paste includes 21st Memory News, set `news` with `title`, `embed_url`, and `blurb` (the paste description). Do not listen to the report to write the blurb. The installer fills duration, the watch URL, and the cover from Rumble when the paste omits them, writes the News card on the dive, and rebuilds the News hub. A report already on the hub with the same embed is updated and linked to this topic, not copied. Omit `news` to keep an existing one. Set `restamp_added: true` only when the user asks a replacement to show on Recently added.
3. `node scripts/install.js topic {source} {id}`
   - If a matching `{id}.quiz.js` payload is also ready in this turn, run `node scripts/install.js all {source} {id}` instead (one rebuild).
4. If verify fails, fix the payload and rerun install. Do not rebuild the whole site.
5. Stop after `Verify passed`. Do not start a server, open the page, walk the UI, or launch `/review`. Do not run `node scripts/generate-image-variants.js` with no path, and do not run `npm run build`. Both refresh every infographic plate whose original no longer matches the manifest, including unrelated typo corrections. Do not `git checkout` `images/thumbs/infographics`. For this topic's new plate only, after install run `node scripts/generate-image-variants.js --only images/{source}/{file}.webp`, then `node scripts/build-static-dives.js --only {source}/{id}`.
6. Homepage "Recently added" reads `added` from `data/{source}-topics-index.json` through `data/latest.json`. The first publish of a placeholder stamps the current local time as a full ISO timestamp (`YYYY-MM-DDTHH:MM:SS±HH:MM`) on the catalog, and the installer copies that stamp onto the index. Later edits keep it. A topic with coming-soon children still belongs on the shelf. After install, confirm this topic is the first item in `data/latest.json` with that timestamp.
7. If the paste (or the set this topic belongs to) includes a new song, add the song on YouTube to the **21st Memory Soundtrack** playlist. That playlist is what the Listen page's random-song player plays from — a song that is not in the playlist does not play on the website. If the song is a 432 Hz version, also add it to the **21st Memory Soundtrack (432 Hz)** playlist. This is part of the install, not a follow-up.

When asked to review, commit, and push after this install: do not launch the review skill. Confirm Verify passed, stage only this topic’s payload, data, images, dive, and sitemap files (neighbor dive rebuilds are expected), commit, and push if asked. A replacement commit is `Rewrite {Title} topic and Living Truth quiz.` Fetch again before the push. If origin moved, rebase only this commit onto origin/main. Never force-push. If the rebase conflicts, stop. Stage a shared hub or sitemap only when the diff adds or updates this topic. If it removes another topic's card, link, or copy, stop. Do not write long memory notes.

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
  // Set when the paste includes a comic image and a comic PDF.
  // Title falls back to the existing comic, then to the image filename.
  // pages is the PDF page count. blurb is one or two sentences from the comic.
  comic: {
    title: 'Comic Title',
    source: 'Comic_Image.webp',
    drive_url: 'https://drive.google.com/file/d/.../view?usp=sharing',
    pages: 12,
    blurb: 'Lira and Tavi look up and notice something wrong. The sky is not what they were told.'
  },
  // Set when the paste includes an immersive audio embed.
  // blurb is the paste description. duration, watch_url, and the cover
  // are filled from Rumble when omitted. order is per series (1 is first).
  immersive_audio: {
    title: 'Immersive audio title',
    embed_url: 'https://rumble.com/embed/...',
    blurb: 'One or two sentences from the paste, for the Listen card.',
    order: 1
  },
  // Set when the paste includes an Old Time Radio embed.
  // blurb is the paste description. duration, watch_url, and the cover
  // are filled from Rumble when omitted. An existing hub episode with the
  // same embed is linked to this topic instead of copied.
  old_time_radio: {
    title: 'Old Time Radio title',
    embed_url: 'https://rumble.com/embed/...',
    blurb: 'One or two sentences from the paste, for the Radio card.'
  },
  // Set when the paste includes a 21st Memory News embed.
  // blurb is the paste description. duration, watch_url, and the cover
  // are filled from Rumble when omitted. An existing hub report with the
  // same embed is linked to this topic instead of copied.
  news: {
    title: '21st Memory News title',
    embed_url: 'https://rumble.com/embed/...',
    blurb: 'One or two sentences from the paste, for the News card.'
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
- A payload `comic` writes the cover to `images/comics/{slug}-cover.webp`, saves `topic.comic` (including `order` when set), rebuilds that reader page and the comics hub, and the dive renders the comic card from that field
- A payload `immersive_audio` saves `topic.immersive_audio`, takes the cover from a pasted image or the Rumble thumbnail at `images/immersive/{slug}-cover.webp`, and rebuilds the Listen hub. The dive shows it under the Listen pill. Missing thumbnail fails install — rerun once Rumble's thumbnail is ready
- A payload `old_time_radio` saves `topic.old_time_radio`, takes the cover from a pasted image, an existing Radio-hub episode with the same embed, or the Rumble thumbnail at `images/radio/{slug}-cover.webp`, and rebuilds the Radio hub. The dive shows it under the Radio pill. The same embed updates that episode and links it to this topic. Missing thumbnail fails install — rerun once Rumble's thumbnail is ready
- A payload `news` saves `topic.news`, takes the cover from a pasted image, an existing News-hub report with the same embed, or the Rumble thumbnail at `images/news/{slug}-cover.webp`, and rebuilds the News hub. The dive shows it under the News pill. The same embed updates that report and links it to this topic. Missing thumbnail fails install — rerun once Rumble's thumbnail is ready
- At least one Rumble video; every video must have a Rumble poster (missing posters fail install — rerun once Rumble's thumbnail is ready)
- PDF URL required
