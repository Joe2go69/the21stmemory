/**
 * Shared topic add/update pipeline.
 * Used by scripts/apply-topic.js. Do not copy into per-topic scripts.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { ensureTopicVariants } = require('./image-variants');
const { attachRumblePosters, fetchRumbleMediaMeta } = require('./rumble-poster');
const { localIsoTimestamp } = require('./topic-added');

const ROOT = path.join(__dirname, '..', '..');

const TOPIC_MAX_EDGE = 1400;
const TOPIC_QUALITY = 80;
const INFOGRAPHIC_QUALITY = 85;
const PDF_QUALITY = 82;

const REQUIRED_SECTIONS = [
  '## Overview',
  '## Key Terminology',
  '## Core Revelations',
  '## Detailed Mechanics and Key Elements',
  '## Broader Context and Interconnections',
  '## Strategic Implications'
];

function knownSources() {
  const sourcesPath = path.join(ROOT, 'data', 'sources.json');
  const data = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'));
  return (data.sources || []).map((s) => s.id);
}

function toKebab(filename) {
  const ext = path.extname(filename);
  const base = filename.slice(0, -ext.length);
  return (
    base
      .replace(/[()]/g, '')
      .replace(/_/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() + ext.toLowerCase()
  );
}

function imageDir(source) {
  return path.join(ROOT, 'images', source);
}

function webPath(source, name) {
  return `images/${source}/${name}`;
}

function normalizeImage(source, sourceName, preferredTarget) {
  const dir = imageDir(source);
  const src = path.join(dir, sourceName);
  if (!fs.existsSync(src)) {
    if (preferredTarget) {
      const pref = path.join(dir, preferredTarget);
      if (fs.existsSync(pref)) {
        console.log(`OK (already normalized): ${preferredTarget}`);
        return webPath(source, preferredTarget);
      }
    }
    const kebab = toKebab(sourceName);
    const kebabFull = path.join(dir, kebab);
    if (fs.existsSync(kebabFull)) {
      console.log(`OK (already normalized): ${kebab}`);
      return webPath(source, kebab);
    }
    throw new Error(`Source image missing: ${webPath(source, sourceName)}`);
  }

  let targetName = preferredTarget || toKebab(sourceName);
  let n = 2;
  while (true) {
    const dest = path.join(dir, targetName);
    if (path.resolve(src) === path.resolve(dest)) {
      return webPath(source, targetName);
    }
    if (!fs.existsSync(dest)) break;
    const fromStat = fs.statSync(src);
    const toStat = fs.statSync(dest);
    if (fromStat.size === toStat.size) {
      fs.unlinkSync(src);
      console.log(`Removed duplicate source (same size as ${targetName}): ${sourceName}`);
      return webPath(source, targetName);
    }
    const ext = path.extname(preferredTarget || toKebab(sourceName));
    const stem = path.basename(preferredTarget || toKebab(sourceName), ext);
    targetName = `${stem}-${n}${ext}`;
    n += 1;
  }

  fs.renameSync(src, path.join(dir, targetName));
  console.log(`Renamed: ${sourceName} → ${targetName}`);
  return webPath(source, targetName);
}

async function compressImage(relPath, { maxEdge = null, quality = 80 } = {}) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing image for compress: ${relPath}`);
  }
  const before = fs.statSync(full).size;
  const input = fs.readFileSync(full);
  const meta = await sharp(input, { failOn: 'none' }).metadata();
  const w = meta.width || 0;
  const h = meta.height || 0;
  if (!w || !h) {
    console.warn(`Skip compress (no dimensions): ${relPath}`);
    return;
  }

  let pipeline = sharp(input, { failOn: 'none' });
  if (maxEdge) {
    const long = Math.max(w, h);
    if (long > maxEdge) {
      if (w >= h) pipeline = pipeline.resize({ width: maxEdge, withoutEnlargement: true });
      else pipeline = pipeline.resize({ height: maxEdge, withoutEnlargement: true });
    }
  }

  const outBuf = await pipeline.webp({ quality, alphaQuality: 90, effort: 5 }).toBuffer();

  if (outBuf.length >= before * 0.97) {
    console.log(
      `Compress skip (no gain): ${path.basename(relPath)} ${Math.round(before / 1024)}KB`
    );
    return;
  }

  fs.writeFileSync(full, outBuf);
  const afterMeta = await sharp(outBuf, { failOn: 'none' }).metadata();
  console.log(
    `Compressed: ${path.basename(relPath)} ${Math.round(before / 1024)}→${Math.round(outBuf.length / 1024)}KB ` +
      `(${w}x${h}→${afterMeta.width}x${afterMeta.height}, q=${quality})`
  );
}

function findNode(topics, id) {
  for (const t of topics) {
    if (t.id === id) return t;
    if (t.subtopics) {
      const found = findNode(t.subtopics, id);
      if (found) return found;
    }
  }
  return null;
}

function findAndUpdate(topics, topicId, next) {
  for (let i = 0; i < topics.length; i++) {
    if (topics[i].id === topicId) {
      const existingSubtopics = topics[i].subtopics;
      const existingQuiz = topics[i].quiz;
      const existingMainRoot = topics[i].is_main_root;
      const existingLangs = topics[i].video_languages;
      const existingLangCount = topics[i].video_language_count;
      topics[i] = { ...next };
      if (existingSubtopics) topics[i].subtopics = existingSubtopics;
      if (existingQuiz) topics[i].quiz = existingQuiz;
      if (existingMainRoot) topics[i].is_main_root = existingMainRoot;
      if (Array.isArray(next.video_languages) && next.video_languages.length) {
        topics[i].video_languages = next.video_languages;
        topics[i].video_language_count = next.video_languages.filter(
          (l) => l && Array.isArray(l.videos) && l.videos.length
        ).length;
      } else if (existingLangs) {
        topics[i].video_languages = existingLangs;
        if (existingLangCount) topics[i].video_language_count = existingLangCount;
      }
      return true;
    }
    if (topics[i].subtopics && findAndUpdate(topics[i].subtopics, topicId, next)) {
      return true;
    }
  }
  return false;
}

function collectImageFields(topics, out = []) {
  for (const t of topics) {
    for (const key of ['topic_image', 'infographic_image', 'pdf_preview_image']) {
      if (t[key]) out.push({ id: t.id, key, path: t[key] });
    }
    if (t.subtopics) collectImageFields(t.subtopics, out);
  }
  return out;
}

function assertKebabWebp(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) throw new Error(`Missing image file: ${rel}`);
  const base = path.basename(rel);
  if (base !== base.toLowerCase() || /[_\s]/.test(base)) {
    throw new Error(`Image path not normalized kebab-case: ${rel}`);
  }
}

function driveFileId(value) {
  const s = String(value || '').trim();
  if (!s) return '';
  const fromPath = s.match(/\/file\/d\/([^/?#]+)/) || s.match(/[?&]id=([^&#]+)/);
  if (fromPath) return fromPath[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(s)) return s;
  return '';
}

function comicSlug(title) {
  return toKebab(`${title}.webp`).replace(/['’]/g, '').replace(/\.webp$/, '');
}

function formatClock(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return '';
  const total = Math.round(n);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (v) => String(v).padStart(2, '0');
  if (h) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

async function saveRemoteWebp(url, coverRel) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Cover download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const dest = path.join(ROOT, coverRel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(buf, { failOn: 'none' }).webp({ quality: TOPIC_QUALITY }).toFile(dest);
}

function slugFromReader(href) {
  return path.basename(String(href || ''), '.html');
}

function titleFromImage(filename) {
  return String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function placeComicCover(source, sourceName, coverRel) {
  const dest = path.join(ROOT, coverRel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (sourceName) {
    const src = path.join(imageDir(source), sourceName);
    if (fs.existsSync(src)) {
      if (path.resolve(src) !== path.resolve(dest)) {
        fs.copyFileSync(src, dest);
        fs.unlinkSync(src);
        console.log(`Comic cover: ${sourceName} → ${coverRel}`);
      }
    } else if (!fs.existsSync(dest)) {
      throw new Error(`Comic image missing: images/${source}/${sourceName}`);
    } else {
      console.log(`OK (comic cover already placed): ${coverRel}`);
    }
  } else if (!fs.existsSync(dest)) {
    throw new Error(`Comic cover missing: ${coverRel}`);
  }
  await compressImage(coverRel, { maxEdge: TOPIC_MAX_EDGE, quality: TOPIC_QUALITY });
}

/**
 * Paste `comic` becomes the topic field the dive card, reader, and hub read.
 * Omit `comic` to keep an existing one. Title, blurb, pages, and reader path
 * fall back to the existing comic when the paste does not replace them.
 */
async function resolveComic(payload, existingHeavy) {
  const prev = existingHeavy && existingHeavy.comic ? existingHeavy.comic : null;
  const incoming = payload.comic;
  if (!incoming) return prev;

  const drive =
    driveFileId(incoming.drive_file_id) ||
    driveFileId(incoming.drive_url || incoming.pdf_url) ||
    (prev && prev.drive_file_id) ||
    '';
  if (!drive) throw new Error('Comic needs a Drive file id or share URL');

  const title = String(incoming.title || (prev && prev.title) || titleFromImage(incoming.source) || '').trim();
  if (!title) throw new Error('Comic needs a title');

  const slug =
    String(incoming.slug || '').trim() ||
    slugFromReader(incoming.reader_href) ||
    slugFromReader(prev && prev.reader_href) ||
    comicSlug(title);
  const reader_href = incoming.reader_href || (prev && prev.reader_href) || `comics/${slug}.html`;
  const cover_image = incoming.cover_image || (prev && prev.cover_image) || `images/comics/${slug}-cover.webp`;

  if (incoming.source || !fs.existsSync(path.join(ROOT, cover_image))) {
    await placeComicCover(payload.source, incoming.source, cover_image);
  }

  const comic = {
    title,
    reader_href,
    cover_image,
    drive_file_id: drive
  };
  if (incoming.pages != null && incoming.pages !== '') {
    const pages = Number(incoming.pages);
    if (!Number.isFinite(pages) || pages <= 0) throw new Error('Comic pages must be a positive number');
    comic.pages = pages;
  } else if (prev && prev.pages) {
    comic.pages = prev.pages;
  }
  const blurb = incoming.blurb != null ? String(incoming.blurb).trim() : (prev && prev.blurb) || '';
  if (blurb) comic.blurb = blurb;
  if (incoming.order != null && incoming.order !== '') {
    const order = Number(incoming.order);
    if (!Number.isFinite(order) || order <= 0) throw new Error('Comic order must be a positive number');
    comic.order = order;
  } else if (prev && prev.order) {
    comic.order = prev.order;
  }
  return comic;
}

/**
 * Paste `immersive_audio` becomes the topic field the dive Listen card and
 * the Listen hub read. Omit it to keep an existing one. Duration, the watch
 * URL, and the cover are filled from Rumble when the paste does not include
 * them. The blurb is the paste description. Do not transcribe the audio.
 */
async function resolveImmersive(payload, existingHeavy) {
  const prev = existingHeavy && existingHeavy.immersive_audio ? existingHeavy.immersive_audio : null;
  const incoming = payload.immersive_audio;
  if (!incoming) return prev;

  const embed_url = String(incoming.embed_url || (prev && prev.embed_url) || '').trim();
  if (!embed_url) throw new Error('Immersive audio needs an embed_url');
  const title = String(incoming.title || (prev && prev.title) || '').trim();
  if (!title) throw new Error('Immersive audio needs a title');
  const blurb = String(
    incoming.blurb != null
      ? incoming.blurb
      : incoming.description != null
        ? incoming.description
        : (prev && prev.blurb) || ''
  ).trim();
  if (!blurb) throw new Error('Immersive audio needs a description');

  const meta = await fetchRumbleMediaMeta(embed_url);
  let duration = String(incoming.duration || '').trim();
  if (!duration) duration = formatClock(meta.duration) || (prev && prev.duration) || '';
  let watch_url = String(incoming.watch_url || '').trim();
  if (!watch_url) watch_url = meta.watch_url || (prev && prev.watch_url) || '';

  const slug = comicSlug(title);
  const cover_image =
    incoming.cover_image || (prev && prev.cover_image) || `images/immersive/${slug}-cover.webp`;
  const sourceName = String(incoming.source || incoming.cover_source || '').trim();
  const coverAbs = path.join(ROOT, cover_image);
  if (sourceName) {
    await placeComicCover(payload.source, sourceName, cover_image);
  } else if (!fs.existsSync(coverAbs)) {
    if (!meta.poster_url) {
      throw new Error(
        `Immersive cover missing for ${title}. Wait for Rumble's thumbnail and rerun install.`
      );
    }
    await saveRemoteWebp(meta.poster_url, cover_image);
    await compressImage(cover_image, { maxEdge: TOPIC_MAX_EDGE, quality: TOPIC_QUALITY });
    console.log(`Immersive cover: Rumble thumbnail → ${cover_image}`);
  }

  const audio = { title, embed_url, blurb, cover_image };
  if (watch_url) audio.watch_url = watch_url;
  if (duration) audio.duration = duration;
  const orderValue =
    incoming.order != null && incoming.order !== '' ? incoming.order : prev && prev.order;
  if (orderValue != null && orderValue !== '') {
    const order = Number(orderValue);
    if (!Number.isFinite(order) || order <= 0) throw new Error('Immersive audio order must be a positive number');
    audio.order = order;
  }
  return audio;
}

const RADIO_SERIES = {
  alice: 'Alice',
  breakdown: 'Mega Breakdown',
  ascension: 'Ascension',
  revelations: 'Revelations',
  'special-requests': 'Special Requests'
};

function readRadioData() {
  const file = path.join(ROOT, 'data', 'radio.json');
  if (!fs.existsSync(file)) return { episodes: [], playlists: {} };
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Paste `old_time_radio` becomes the topic field the dive Radio card reads,
 * and an episode on the Radio hub. Omit it to keep an existing one. An
 * episode already on the hub with the same embed is updated and linked to
 * this topic, not copied. Duration, the watch URL, and the cover are filled
 * from Rumble when the paste does not include them.
 */
async function resolveRadio(payload, existingHeavy) {
  const prev = existingHeavy && existingHeavy.old_time_radio ? existingHeavy.old_time_radio : null;
  const incoming = payload.old_time_radio;
  if (!incoming) return prev;

  const embed_url = String(incoming.embed_url || (prev && prev.embed_url) || '').trim();
  if (!embed_url) throw new Error('Old Time Radio needs an embed_url');
  const title = String(incoming.title || (prev && prev.title) || '').trim();
  if (!title) throw new Error('Old Time Radio needs a title');
  const blurb = String(
    incoming.blurb != null
      ? incoming.blurb
      : incoming.description != null
        ? incoming.description
        : (prev && prev.blurb) || ''
  ).trim();
  if (!blurb) throw new Error('Old Time Radio needs a description');

  const data = readRadioData();
  const listed = (data.episodes || []).find((ep) => ep && ep.embed_url === embed_url) || null;

  let meta = { duration: 0, watch_url: '', poster_url: '' };
  try {
    meta = await fetchRumbleMediaMeta(embed_url);
  } catch (err) {
    if (!listed && !(prev && prev.cover_image)) throw err;
    console.log(`Radio metadata kept from the hub for ${title}: ${err.message}`);
  }

  let duration = String(incoming.duration || '').trim();
  if (!duration) duration = formatClock(meta.duration) || (prev && prev.duration) || (listed && listed.duration) || '';
  let watch_url = String(incoming.watch_url || '').trim();
  if (!watch_url) watch_url = meta.watch_url || (prev && prev.watch_url) || (listed && listed.watch_url) || '';

  const slug = comicSlug(title);
  const cover_image =
    incoming.cover_image ||
    (prev && prev.cover_image) ||
    (listed && listed.cover_image) ||
    `images/radio/${slug}-cover.webp`;
  const sourceName = String(incoming.source || incoming.cover_source || '').trim();
  const coverAbs = path.join(ROOT, cover_image);
  if (sourceName) {
    await placeComicCover(payload.source, sourceName, cover_image);
  } else if (!fs.existsSync(coverAbs)) {
    if (!meta.poster_url) {
      throw new Error(
        `Old Time Radio cover missing for ${title}. Wait for Rumble's thumbnail and rerun install.`
      );
    }
    await saveRemoteWebp(meta.poster_url, cover_image);
    await compressImage(cover_image, { maxEdge: TOPIC_MAX_EDGE, quality: TOPIC_QUALITY });
    console.log(`Radio cover: Rumble thumbnail → ${cover_image}`);
  }

  const radio = { title, embed_url, blurb, cover_image };
  if (watch_url) radio.watch_url = watch_url;
  if (duration) radio.duration = duration;
  const orderValue =
    incoming.order != null && incoming.order !== ''
      ? incoming.order
      : (prev && prev.order) || (listed && listed.order);
  if (orderValue != null && orderValue !== '') {
    const order = Number(orderValue);
    if (!Number.isFinite(order) || order <= 0) throw new Error('Old Time Radio order must be a positive number');
    radio.order = order;
  }

  const episode = {
    blurb: radio.blurb,
    cover_image: radio.cover_image,
    embed_url: radio.embed_url,
    series: (listed && listed.series) || RADIO_SERIES[payload.source] || payload.source,
    title: radio.title,
    source: payload.source,
    topic_id: payload.id
  };
  if (radio.duration) episode.duration = radio.duration;
  if (radio.watch_url) episode.watch_url = radio.watch_url;
  if (radio.order) episode.order = radio.order;

  const episodes = Array.isArray(data.episodes) ? data.episodes.slice() : [];
  const idx = episodes.findIndex((ep) => ep && ep.embed_url === embed_url);
  if (idx >= 0) {
    episodes[idx] = {
      ...episodes[idx],
      ...episode,
      order: episodes[idx].order || episode.order
    };
  } else {
    if (!episode.order) episode.order = 1000;
    episodes.push(episode);
  }
  data.episodes = episodes;
  fs.writeFileSync(path.join(ROOT, 'data', 'radio.json'), JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`Radio hub episode: ${title}`);

  return radio;
}

function readNewsData() {
  const file = path.join(ROOT, 'data', 'news.json');
  if (!fs.existsSync(file)) return { episodes: [], playlists: {} };
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Paste `news` becomes the topic field the dive News card reads, and an
 * episode on the 21st Memory News hub. Omit it to keep an existing one. An
 * episode already on the hub with the same embed is updated and linked to
 * this topic, not copied. Duration, the watch URL, and the cover are filled
 * from Rumble when the paste does not include them.
 */
async function resolveNews(payload, existingHeavy) {
  const prev = existingHeavy && existingHeavy.news ? existingHeavy.news : null;
  const incoming = payload.news;
  if (!incoming) return prev;

  const embed_url = String(incoming.embed_url || (prev && prev.embed_url) || '').trim();
  if (!embed_url) throw new Error('21st Memory News needs an embed_url');
  const title = String(incoming.title || (prev && prev.title) || '').trim();
  if (!title) throw new Error('21st Memory News needs a title');
  const blurb = String(
    incoming.blurb != null
      ? incoming.blurb
      : incoming.description != null
        ? incoming.description
        : (prev && prev.blurb) || ''
  ).trim();
  if (!blurb) throw new Error('21st Memory News needs a description');

  const data = readNewsData();
  const listed = (data.episodes || []).find((ep) => ep && ep.embed_url === embed_url) || null;

  let meta = { duration: 0, watch_url: '', poster_url: '' };
  try {
    meta = await fetchRumbleMediaMeta(embed_url);
  } catch (err) {
    if (!listed && !(prev && prev.cover_image)) throw err;
    console.log(`News metadata kept from the hub for ${title}: ${err.message}`);
  }

  let duration = String(incoming.duration || '').trim();
  if (!duration) duration = formatClock(meta.duration) || (prev && prev.duration) || (listed && listed.duration) || '';
  let watch_url = String(incoming.watch_url || '').trim();
  if (!watch_url) watch_url = meta.watch_url || (prev && prev.watch_url) || (listed && listed.watch_url) || '';

  const slug = comicSlug(title);
  const cover_image =
    incoming.cover_image ||
    (prev && prev.cover_image) ||
    (listed && listed.cover_image) ||
    `images/news/${slug}-cover.webp`;
  const sourceName = String(incoming.source || incoming.cover_source || '').trim();
  const coverAbs = path.join(ROOT, cover_image);
  if (sourceName) {
    await placeComicCover(payload.source, sourceName, cover_image);
  } else if (!fs.existsSync(coverAbs)) {
    if (!meta.poster_url) {
      throw new Error(
        `21st Memory News cover missing for ${title}. Wait for Rumble's thumbnail and rerun install.`
      );
    }
    await saveRemoteWebp(meta.poster_url, cover_image);
    await compressImage(cover_image, { maxEdge: TOPIC_MAX_EDGE, quality: TOPIC_QUALITY });
    console.log(`News cover: Rumble thumbnail → ${cover_image}`);
  }

  const news = { title, embed_url, blurb, cover_image };
  if (watch_url) news.watch_url = watch_url;
  if (duration) news.duration = duration;
  const orderValue =
    incoming.order != null && incoming.order !== ''
      ? incoming.order
      : (prev && prev.order) || (listed && listed.order);
  if (orderValue != null && orderValue !== '') {
    const order = Number(orderValue);
    if (!Number.isFinite(order) || order <= 0) throw new Error('21st Memory News order must be a positive number');
    news.order = order;
  }

  const episode = {
    blurb: news.blurb,
    cover_image: news.cover_image,
    embed_url: news.embed_url,
    series: (listed && listed.series) || RADIO_SERIES[payload.source] || payload.source,
    title: news.title,
    source: payload.source,
    topic_id: payload.id
  };
  if (news.duration) episode.duration = news.duration;
  if (news.watch_url) episode.watch_url = news.watch_url;
  if (news.order) episode.order = news.order;

  const episodes = Array.isArray(data.episodes) ? data.episodes.slice() : [];
  const idx = episodes.findIndex((ep) => ep && ep.embed_url === embed_url);
  if (idx >= 0) {
    episodes[idx] = {
      ...episodes[idx],
      ...episode,
      order: episodes[idx].order || episode.order
    };
  } else {
    if (!episode.order) episode.order = 1000;
    episodes.push(episode);
  }
  data.episodes = episodes;
  fs.writeFileSync(path.join(ROOT, 'data', 'news.json'), JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`News hub episode: ${title}`);

  return news;
}

async function applyTopic(payload) {
  const source = payload.source;
  const topicId = payload.id;
  if (!source || !topicId || !payload.title || !payload.report) {
    throw new Error('Payload needs source, id, title, report');
  }
  if (!knownSources().includes(source)) {
    throw new Error(`Unknown source: ${source}`);
  }

  const imgs = payload.images || {};
  if (!imgs.topic || !imgs.pdfPreview || !imgs.infographic) {
    throw new Error('Payload.images needs topic, pdfPreview, infographic ({ source, target })');
  }

  const topicImage = normalizeImage(source, imgs.topic.source, imgs.topic.target);
  const pdfPreview = normalizeImage(source, imgs.pdfPreview.source, imgs.pdfPreview.target);
  const infographic = normalizeImage(
    source,
    imgs.infographic.source,
    imgs.infographic.target
  );

  await compressImage(topicImage, { maxEdge: TOPIC_MAX_EDGE, quality: TOPIC_QUALITY });
  // Small display copies for thumbnails / phone hero (images/thumbs/…); originals untouched.
  await ensureTopicVariants(topicImage, { force: true });
  await compressImage(pdfPreview, { maxEdge: null, quality: PDF_QUALITY });
  await compressImage(infographic, { maxEdge: null, quality: INFOGRAPHIC_QUALITY });

  const videos = payload.rumble_videos || [];
  if (!videos.length) throw new Error('Need at least 1 rumble video');
  if (!payload.slide_deck_pdf_url) throw new Error('Missing slide_deck_pdf_url');

  const posterLists = [videos];
  if (Array.isArray(payload.video_languages)) {
    for (const lang of payload.video_languages) {
      if (Array.isArray(lang?.videos) && lang.videos.length) posterLists.push(lang.videos);
    }
  }
  const posterStats = { attached: 0, skipped: 0, failed: 0 };
  for (const list of posterLists) {
    const stats = await attachRumblePosters(list);
    posterStats.attached += stats.attached;
    posterStats.skipped += stats.skipped;
    posterStats.failed += stats.failed;
  }
  const missingPosters = posterLists
    .flat()
    .filter((v) => v && v.embed_url && !/^https:\/\//i.test(String(v.poster_url || '').trim()))
    .map((v) => v.title || v.embed_url);
  if (missingPosters.length) {
    throw new Error(
      `Rumble poster missing for: ${missingPosters.join(', ')}. Wait for Rumble's thumbnail and rerun install.`
    );
  }

  const next = {
    id: topicId,
    title: payload.title,
    description: payload.description || '',
    topic_image: topicImage,
    report: payload.report,
    infographic_image: infographic,
    pdf_preview_image: pdfPreview,
    slide_deck_pdf_url: payload.slide_deck_pdf_url,
    rumble_videos: videos,
    is_placeholder: false
  };
  if (Array.isArray(payload.video_languages) && payload.video_languages.length) {
    next.video_languages = payload.video_languages;
    next.video_language_count = payload.video_languages.filter(
      (l) => l && Array.isArray(l.videos) && l.videos.length
    ).length;
  }

  const sourceFile = path.join(ROOT, 'data', `${source}-topics.json`);
  const tree = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));

  const beforeOthers = collectImageFields(tree.topics)
    .filter((e) => e.id !== topicId)
    .map((e) => `${e.id}|${e.key}|${e.path}`)
    .sort();

  // `added` = publish time. Keep it if the topic was already live (edits never
  // move it); stamp the current local time (full ISO timestamp, so same-day
  // topics sort by time) when a placeholder/stub is published for the first time.
  const existingNode = findNode(tree.topics, topicId);
  const wasLive =
    existingNode &&
    !existingNode.is_placeholder &&
    existingNode.report &&
    !String(existingNode.report).includes('TODO');
  // A live topic keeps its publish time. restamp_added is only for a
  // replacement the user asked to put back on Recently added.
  next.added =
    wasLive && existingNode.added && !payload.restamp_added
      ? existingNode.added
      : localIsoTimestamp();

  if (!findAndUpdate(tree.topics, topicId, next)) {
    throw new Error(
      `${topicId} not found in data/${source}-topics.json. Stop — do not invent a parent.`
    );
  }

  const afterOthers = collectImageFields(tree.topics)
    .filter((e) => e.id !== topicId)
    .map((e) => `${e.id}|${e.key}|${e.path}`)
    .sort();
  if (JSON.stringify(beforeOthers) !== JSON.stringify(afterOthers)) {
    throw new Error('Safety check failed: another topic image path was modified');
  }

  const ours = new Set([topicImage, infographic, pdfPreview]);
  const collisions = collectImageFields(tree.topics).filter(
    (e) => e.id !== topicId && ours.has(e.path)
  );
  if (collisions.length) {
    throw new Error(
      'Image path collision with other topics:\n' +
        collisions.map((c) => `${c.id}.${c.key} = ${c.path}`).join('\n')
    );
  }

  fs.writeFileSync(sourceFile, JSON.stringify(tree, null, 2) + '\n', 'utf8');

  const topicFile = path.join(ROOT, 'data', `${source}-topics`, `${topicId}.json`);
  const existingHeavy = fs.existsSync(topicFile)
    ? JSON.parse(fs.readFileSync(topicFile, 'utf8'))
    : {};
  const comic = await resolveComic(payload, existingHeavy);
  const immersive = await resolveImmersive(payload, existingHeavy);
  const radio = await resolveRadio(payload, existingHeavy);
  const news = await resolveNews(payload, existingHeavy);
  const heavy = {
    id: topicId,
    report: next.report,
    infographic_image: next.infographic_image,
    pdf_preview_image: next.pdf_preview_image,
    slide_deck_pdf_url: next.slide_deck_pdf_url
  };
  if (comic) heavy.comic = comic;
  if (immersive) heavy.immersive_audio = immersive;
  if (radio) heavy.old_time_radio = radio;
  if (news) heavy.news = news;
  heavy.rumble_videos = next.rumble_videos;
  const sourceNode = findNode(tree.topics, topicId);
  if (sourceNode?.quiz) heavy.quiz = sourceNode.quiz;
  else if (existingHeavy.quiz) heavy.quiz = existingHeavy.quiz;
  if (next.video_languages) heavy.video_languages = next.video_languages;
  else if (existingHeavy.video_languages) heavy.video_languages = existingHeavy.video_languages;

  fs.writeFileSync(topicFile, JSON.stringify(heavy, null, 2) + '\n', 'utf8');

  for (const rel of [topicImage, infographic, pdfPreview]) assertKebabWebp(rel);
  if (comic && comic.cover_image) assertKebabWebp(comic.cover_image);
  if (immersive && immersive.cover_image) assertKebabWebp(immersive.cover_image);
  if (radio && radio.cover_image) assertKebabWebp(radio.cover_image);
  if (news && news.cover_image) assertKebabWebp(news.cover_image);

  const updated = findNode(
    JSON.parse(fs.readFileSync(sourceFile, 'utf8')).topics,
    topicId
  );
  const missing = REQUIRED_SECTIONS.filter((h) => !updated.report.includes(h));
  if (missing.length) throw new Error(`Missing report sections: ${missing.join(', ')}`);
  if (updated.is_placeholder) throw new Error('Topic still marked as placeholder');
  if ((updated.topic_image || '').includes('placeholder')) {
    throw new Error('topic_image still points at placeholder');
  }
  if (updated.report.includes('TODO')) throw new Error('Report still contains TODO');

  console.log('Updated', topicId);
  console.log('  added:', next.added);
  console.log('  topic_image:', topicImage);
  console.log('  pdf_preview_image:', pdfPreview);
  console.log('  infographic_image:', infographic);
  console.log('  videos:', videos.length);
  console.log(
    '  posters:',
    `${posterStats.attached} fetched, ${posterStats.skipped} kept, ${posterStats.failed} missing`
  );
  console.log('  PDF:', payload.slide_deck_pdf_url);
  if (comic) {
    console.log('  comic:', `${comic.title} → ${comic.reader_href}`);
  }
  if (immersive) {
    console.log('  immersive:', `${immersive.title}${immersive.duration ? ` (${immersive.duration})` : ''}`);
  }
  console.log('  other topics image paths unchanged:', beforeOthers.length);
  return { topicImage, pdfPreview, infographic, videos: videos.length, comic, immersive };
}

function patchIndexNode(topics, topicId, patch) {
  for (const t of topics || []) {
    if (t.id === topicId) {
      Object.assign(t, patch);
      return true;
    }
    if (t.subtopics && patchIndexNode(t.subtopics, topicId, patch)) return true;
  }
  return false;
}

function countIndexStats(topics) {
  let live = 0;
  let total = 0;
  const walk = (items) => {
    for (const item of items || []) {
      total += 1;
      if (!item.is_placeholder) live += 1;
      if (item.subtopics) walk(item.subtopics);
    }
  };
  walk(topics);
  return { live, total };
}

/** Update this topic's index/stats only. Does not rewrite sibling topic JSON files. */
function refreshTopicIndex(source, topicId) {
  const sourceFile = path.join(ROOT, 'data', `${source}-topics.json`);
  const tree = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
  const node = findNode(tree.topics, topicId);
  if (!node) {
    throw new Error(`${topicId} not found in data/${source}-topics.json`);
  }

  const indexPath = path.join(ROOT, 'data', `${source}-topics-index.json`);
  if (!fs.existsSync(indexPath)) {
    throw new Error(`Missing ${path.relative(ROOT, indexPath)}`);
  }
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const indexPatch = {
    title: node.title,
    description: node.description || '',
    topic_image: node.topic_image || '',
    is_placeholder: !!node.is_placeholder
  };
  // Homepage "Recently added" reads this index date via data/latest.json.
  if (node.added) indexPatch.added = node.added;
  if (node.is_main_root) indexPatch.is_main_root = true;
  if (node.video_language_count) indexPatch.video_language_count = node.video_language_count;
  const ok = patchIndexNode(index.topics, topicId, indexPatch);
  if (!ok) {
    throw new Error(`${topicId} not found in data/${source}-topics-index.json`);
  }
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n', 'utf8');

  const stats = countIndexStats(index.topics);
  const statsPath = path.join(ROOT, 'data', `${source}-stats.json`);
  let previousStats = {};
  try {
    previousStats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
  } catch (_) {}
  // Homepage series order reads these. A count refresh must not drop them.
  if (previousStats.added) stats.added = previousStats.added;
  if (previousStats.updated) stats.updated = previousStats.updated;
  fs.writeFileSync(statsPath, JSON.stringify(stats, null, 2) + '\n', 'utf8');

  const sourcesPath = path.join(ROOT, 'data', 'sources.json');
  const sources = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'));
  let live = 0;
  let total = 0;
  for (const s of sources.sources || []) {
    const p = path.join(ROOT, 'data', `${s.id}-stats.json`);
    // Count every series, including titles_only. Mind Map nodes are their own
    // topics (new reports), so they belong in the archive totals.
    if (!fs.existsSync(p)) continue;
    const st = JSON.parse(fs.readFileSync(p, 'utf8'));
    live += st.live || 0;
    total += st.total || 0;
  }
  const archive = {
    sources: (sources.sources || []).length,
    live,
    total
  };
  fs.writeFileSync(
    path.join(ROOT, 'data', 'archive-stats.json'),
    JSON.stringify(archive, null, 2) + '\n',
    'utf8'
  );
  console.log(
    `Index/stats refreshed for ${topicId} (${stats.live}/${stats.total} live in ${source})`
  );
  return { stats, archive };
}

module.exports = {
  ROOT,
  knownSources,
  toKebab,
  normalizeImage,
  compressImage,
  findNode,
  applyTopic,
  refreshTopicIndex,
  TOPIC_MAX_EDGE,
  TOPIC_QUALITY,
  INFOGRAPHIC_QUALITY,
  PDF_QUALITY,
  REQUIRED_SECTIONS
};
